import SwiftUI
import UIKit

/// Paleta esportiva do GymTrainer (mesmas cores do app web).
/// Tema escuro: verde-limão sobre preto. Tema claro: verde mais escuro para manter o contraste.
/// Fica em Shared/ para valer no iPhone e no Apple Watch.
enum Theme {
    static let accent = Color(UIColor { trait in
        trait.userInterfaceStyle == .dark
            ? UIColor(red: 0xC6 / 255, green: 0xF4 / 255, blue: 0x32 / 255, alpha: 1)
            : UIColor(red: 0x3F / 255, green: 0x8C / 255, blue: 0x00 / 255, alpha: 1)
    })

    /// Texto e ícones sobre o destaque (preto no escuro, branco no claro).
    static let accentInk = Color(UIColor { trait in
        trait.userInterfaceStyle == .dark ? UIColor(red: 0x0A / 255, green: 0x0C / 255, blue: 0x0E / 255, alpha: 1) : .white
    })

    /// Fundo suave para destaques (faixas e cartões em destaque).
    static let accentSoft = Color(UIColor { trait in
        trait.userInterfaceStyle == .dark ? UIColor(red: 0x26 / 255, green: 0x32 / 255, blue: 0x0F / 255, alpha: 1)
            : UIColor(red: 0xE4 / 255, green: 0xF4 / 255, blue: 0xCF / 255, alpha: 1)
    })
}
