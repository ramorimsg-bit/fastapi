import SwiftUI

/// Endereço do servidor da GymTrainer API. Precisa ser alcançável pelo iPhone.
struct ServerSettingsView: View {
    @EnvironmentObject var api: APIClient
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("https://seu-servidor.com", text: $text)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                } header: {
                    Text("Endereço do servidor")
                } footer: {
                    Text("Use o endereço público onde a API está hospedada. Em aparelho real, localhost não funciona.")
                }
                if let error {
                    Section { Text(error).foregroundStyle(.red) }
                }
            }
            .navigationTitle("Servidor")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Salvar") { save() } }
            }
            .onAppear { text = api.baseURL.absoluteString }
        }
    }

    private func save() {
        if let message = api.setBaseURL(text) {
            error = message
        } else {
            dismiss()
        }
    }
}
