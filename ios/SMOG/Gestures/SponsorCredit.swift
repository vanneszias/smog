import SwiftUI

/// Who made the gesture possible. Without internet, or when the logo fails, only the name.
struct SponsorCredit: View {
  let sponsor: Sponsor

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("Mogelijk gemaakt door \(Text(sponsor.name).bold())")
      if let logo = sponsor.logoUrl.flatMap(URL.init(string:)) {
        AsyncImage(url: logo) { image in
          image.resizable().scaledToFit().frame(height: 48).padding(.top, 8)
        } placeholder: {
          Color.clear.frame(width: 0, height: 0)
        }
        // The name is right before it.
        .accessibilityHidden(true)
      }
    }
  }
}
