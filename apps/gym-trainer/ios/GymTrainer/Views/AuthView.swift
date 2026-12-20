import SwiftUI

/// Tela de entrada: cada pessoa tem a própria conta (e-mail e senha).
struct AuthView: View {
    @EnvironmentObject var api: APIClient
    @State private var isRegistering = false
    @State private var email = ""
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?
    @State private var showingServer = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Conta", selection: $isRegistering) {
                        Text("Entrar").tag(false)
                        Text("Criar conta").tag(true)
                    }
                    .pickerStyle(.segmented)
                    .labelsHidden()
                }

                Section {
                    TextField("E-mail", text: $email)
                        .textContentType(.emailAddress)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    SecureField("Senha (mínimo 8 caracteres)", text: $password)
                        .textContentType(isRegistering ? .newPassword : .password)
                }

                if let error {
                    Section { Text(error).foregroundStyle(.red) }
                }

                Section {
                    Button {
                        Task { await submit() }
                    } label: {
                        HStack {
                            Spacer()
                            if busy {
                                ProgressView()
                            } else {
                                Text(isRegistering ? "Criar conta" : "Entrar").bold()
                            }
                            Spacer()
                        }
                    }
                    .disabled(busy || email.isEmpty || password.count < 8)
                }

                Section {
                    Text("Seus dados ficam só na sua conta. Quem usa o mesmo aparelho deve entrar na própria conta.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("GymTrainer")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Servidor", systemImage: "server.rack") { showingServer = true }
                }
            }
            .sheet(isPresented: $showingServer) {
                ServerSettingsView()
            }
        }
    }

    private func submit() async {
        busy = true
        error = nil
        defer { busy = false }
        do {
            if isRegistering {
                try await api.register(email: email, password: password)
            } else {
                try await api.login(email: email, password: password)
            }
        } catch let failure as APIClient.APIError {
            switch failure.status {
            case 401: error = "E-mail ou senha incorretos"
            case 409: error = "Já existe uma conta com este e-mail"
            default: error = failure.localizedDescription
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}
