import SwiftUI
import UIKit

/// Paleta esportiva do GymTrainer (mesmas cores do app web).
/// Tema escuro: verde-limão sobre preto. Tema claro: verde mais escuro para manter o contraste.
/// Fica em Shared/ para valer no iPhone e no Apple Watch.
enum Theme {
    /// Cor que muda com o tema do sistema (escuro ou claro).
    private static func adaptive(dark: UIColor, light: UIColor) -> Color {
        #if os(watchOS)
        // O Apple Watch é sempre escuro e o watchOS não tem UIColor dinâmico.
        return Color(dark)
        #else
        return Color(UIColor(dynamicProvider: { traits in
            traits.userInterfaceStyle == .dark ? dark : light
        }))
        #endif
    }

    private static func rgb(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: 1)
    }

    static let accent = adaptive(dark: rgb(0xC6F432), light: rgb(0x3F8C00))
    /// Texto e ícones sobre o destaque (preto no escuro, branco no claro).
    static let accentInk = adaptive(dark: rgb(0x0A0C0E), light: UIColor.white)
    /// Fundo suave para destaques.
    static let accentSoft = adaptive(dark: rgb(0x26320F), light: rgb(0xE4F4CF))
}
