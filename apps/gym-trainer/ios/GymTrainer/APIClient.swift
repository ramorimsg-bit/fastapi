import Foundation

/// Cliente da GymTrainer API.
@MainActor
final class APIClient: ObservableObject {
    /// Token da conta logada (guardado no Keychain). Sem ele, o app mostra a tela de login.
    @Published private(set) var token: String? = Keychain.read(account: "apiToken")

    var isLoggedIn: Bool { token != nil }

    @Published var userId: String? = UserDefaults.standard.string(forKey: "userId") {
        didSet { UserDefaults.standard.set(userId, forKey: "userId") }
    }

    /// Pessoas cadastradas neste aparelho (você, sua esposa...). `userId` é a pessoa ativa.
    @Published var people: [PersonRef] = APIClient.loadPeople()

    /// Dono do aparelho: só os dados do Apple Health dele são sincronizados com a API.
    @Published var ownerId: String? = UserDefaults.standard.string(forKey: "ownerId") {
        didSet { UserDefaults.standard.set(ownerId, forKey: "ownerId") }
    }

    var isOwnerActive: Bool { userId != nil && userId == ownerId }

    /// Endereço padrão da API. Troque pelo endereço público do servidor depois de hospedá-lo
    /// (em aparelho real, localhost aponta para o próprio iPhone e não funciona).
    static let defaultBaseURL = "http://localhost:8000"

    static func storedBaseURL() -> String {
        UserDefaults.standard.string(forKey: "apiBaseURL") ?? defaultBaseURL
    }

    var baseURL: URL = URL(string: APIClient.storedBaseURL()) ?? URL(string: APIClient.defaultBaseURL)!

    /// Valida e salva o endereço do servidor. Devolve a mensagem de erro, ou nil se deu certo.
    func setBaseURL(_ text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed), let scheme = url.scheme?.lowercased(), url.host != nil else {
            return "Digite o endereço completo, como https://seu-servidor.com"
        }
        guard scheme == "https" || scheme == "http" else { return "Use http:// ou https://" }
        baseURL = url
        UserDefaults.standard.set(trimmed, forKey: "apiBaseURL")
        return nil
    }

    init() {
        // Instalações anteriores tinham uma única pessoa: ela passa a ser o dono do aparelho.
        if let current = userId {
            if ownerId == nil { ownerId = current }
            if !people.contains(where: { $0.id == current }) {
                people.append(PersonRef(id: current, name: "Eu"))
                savePeople()
            }
        }
    }

    private static func loadPeople() -> [PersonRef] {
        guard let data = UserDefaults.standard.data(forKey: "people"),
              let list = try? JSONDecoder().decode([PersonRef].self, from: data) else { return [] }
        return list
    }

    private func savePeople() {
        if let data = try? JSONEncoder().encode(people) { UserDefaults.standard.set(data, forKey: "people") }
    }

    func switchTo(_ id: String) {
        guard people.contains(where: { $0.id == id }) else { return }
        userId = id
    }

    struct APIError: LocalizedError {
        let status: Int
        let body: String
        var errorDescription: String? { "Erro \(status): \(body)" }
    }

    private func request<T: Decodable>(_ method: String, _ path: String, body: Encodable? = nil) async throws -> T {
        var req = URLRequest(url: baseURL.appendingPathComponent(path))
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body { req.httpBody = try JSONCoding.encoder.encode(body) }
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            // Sessão expirada ou revogada: volta para a tela de login (login/cadastro tratam o próprio erro).
            if status == 401 && !path.hasPrefix("auth/") { clearSession() }
            throw APIError(status: status, body: String(decoding: data, as: UTF8.self))
        }
        return try JSONCoding.decoder.decode(T.self, from: data)
    }

    // MARK: Conta

    struct AuthResponse: Decodable {
        let token: String
        let accountId: String
        let email: String
    }

    struct ServerUser: Decodable {
        let id: String
        let name: String
    }

    struct ServerOK: Decodable {
        let status: String
    }

    func register(email: String, password: String) async throws {
        try await authenticate("auth/register", email: email, password: password)
    }

    func login(email: String, password: String) async throws {
        try await authenticate("auth/login", email: email, password: password)
    }

    private func authenticate(_ path: String, email: String, password: String) async throws {
        struct Body: Encodable {
            let email: String
            let password: String
        }
        let auth: AuthResponse = try await request("POST", path, body: Body(email: email, password: password))
        Keychain.save(auth.token, account: "apiToken")
        token = auth.token
        try? await loadUsers()
    }

    /// Baixa as pessoas desta conta (só as cadastradas por ela) e ajusta a pessoa ativa.
    func loadUsers() async throws {
        let list: [ServerUser] = try await request("GET", "users")
        people = list.map { PersonRef(id: $0.id, name: $0.name) }
        savePeople()
        if userId == nil || !people.contains(where: { $0.id == userId }) { userId = people.first?.id }
        if ownerId == nil || !people.contains(where: { $0.id == ownerId }) { ownerId = people.first?.id }
    }

    /// Encerra a sessão no servidor (se possível) e limpa tudo que é deste usuário no aparelho.
    func logout() async {
        if token != nil {
            let _: ServerOK? = try? await request("POST", "auth/logout")
        }
        clearSession()
    }

    func clearSession() {
        Keychain.delete(account: "apiToken")
        token = nil
        userId = nil
        ownerId = nil
        people = []
        UserDefaults.standard.removeObject(forKey: "people")
    }

    private var user: String {
        get throws {
            guard let userId else { throw APIError(status: 401, body: "Cadastro não realizado") }
            return userId
        }
    }

    // MARK: Endpoints

    struct UserPayload: Codable {
        var name: String
        var sex: String
        var birthDate: String
        var heightCm: Double
        var goal: String
        var experience: String
        var activityLevel: String
        var daysPerWeek: Int
        var sessionMinutes: Int
        var injuries: [String]
    }

    struct CreatedUser: Codable { let id: String }

    func createUser(_ payload: UserPayload) async throws {
        let created: CreatedUser = try await request("POST", "users", body: payload)
        if !people.contains(where: { $0.id == created.id }) {
            people.append(PersonRef(id: created.id, name: payload.name))
            savePeople()
        }
        if ownerId == nil { ownerId = created.id }
        userId = created.id
    }

    func currentPlan() async throws -> WorkoutPlan {
        let id = try user
        return try await request("GET", "users/\(id)/plans/current")
    }

    func submitAssessment(_ payload: AssessmentPayload) async throws -> AssessmentResponse {
        let id = try user
        return try await request("POST", "users/\(id)/assessments", body: payload)
    }

    func assessmentStatus() async throws -> AssessmentStatus {
        let id = try user
        return try await request("GET", "users/\(id)/assessments/status")
    }

    func logWorkout(_ summary: WorkoutSummary) async throws {
        let id = try user
        let _: EmptyResponse = try await request("POST", "users/\(id)/workouts", body: summary)
    }

    func syncHealth(_ payload: HealthSyncPayload) async throws {
        let id = try user
        let _: EmptyResponse = try await request("POST", "users/\(id)/health/sync", body: payload)
    }

    func weeklySummary() async throws -> WeeklySummary {
        let id = try user
        return try await request("GET", "users/\(id)/summary/weekly")
    }

    func chat(_ messages: [ChatMessage]) async throws -> ChatMessage {
        struct Body: Encodable { let messages: [ChatMessage] }
        let id = try user
        return try await request("POST", "users/\(id)/coach/chat", body: Body(messages: messages))
    }
}

struct PersonRef: Codable, Hashable, Identifiable {
    let id: String
    var name: String
}

struct EmptyResponse: Decodable {
    init(from decoder: Decoder) throws {}
}

struct ChatMessage: Codable, Hashable, Identifiable {
    var id = UUID()
    let role: String
    let content: String
    enum CodingKeys: String, CodingKey { case role, content }
}

struct AssessmentStatus: Codable {
    let due: Bool
    let nextAssessment: String
    let daysLeft: Int
}

struct WeeklySummary: Codable {
    let workouts: Int
    let planned: Int
    let kcal: Double
    let minutes: Int
    let volumeLoadKg: Double
}

struct AssessmentPayload: Codable {
    var weightKg: Double
    var skinfolds: [String: Double]
    var circumferences: [String: Double]
    var exams: Exams
    var parq: [String: Bool]
    var pushupsMax: Int?
    var plankSeconds: Int?
    var healthkitBodyFatPct: Double?

    struct Exams: Codable {
        var systolicBp: Int?
        var diastolicBp: Int?
        var restingHr: Int?
        var fastingGlucose: Double?
        var hba1c: Double?
        var totalCholesterol: Double?
        var ldl: Double?
        var hdl: Double?
        var triglycerides: Double?
        var vitaminD: Double?
        var vo2max: Double?
        var conditions: [String] = []
    }
}

struct AssessmentResponse: Codable {
    struct Results: Codable {
        struct Composition: Codable {
            let bmi: Double
            let bmiCategory: String
            let bodyFatPct: Double?
            let bodyFatMethod: String?
            let bodyFatCategory: String?
            let fatMassKg: Double?
            let leanMassKg: Double?
        }
        struct Progress: Codable {
            let daysBetween: Int
            let weightKg: Double
            let summary: String
        }
        let composition: Composition
        let alerts: [String]
        let needsMedicalClearance: Bool
        let nextAssessment: String
        let nutrition: Nutrition
        let progress: Progress?
    }
    let id: String
    let results: Results
}

struct HealthSyncPayload: Codable {
    var weightKg: Double?
    var bodyFatPct: Double?
    var leanMassKg: Double?
    var restingHr: Double?
    var hrvMs: Double?
    var vo2max: Double?
    var stepsToday: Int?
    var activeEnergyTodayKcal: Double?
    var workouts: [WorkoutSummary]
}
