import SwiftUI

struct GestureView: View {
  let gesture: Gesture

  @Environment(Catalogue.self) private var catalogue

  private var categories: [String] {
    (catalogue.list?.categories ?? [])
      .filter { gesture.categories.contains($0.slug) }
      .map(\.name)
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        LoopingVideo(gesture: gesture)
        if let sponsor = gesture.sponsor {
          SponsorCredit(sponsor: sponsor)
        } else {
          Link("Sponsor dit gebaar", destination: API.sponsorPage(for: gesture))
        }
        if let description = gesture.description {
          Text(description)
        }
        section("Trefwoorden", gesture.keywords)
        section("Categorieën", categories)
        Text(
          "Deze video's ondersteunen wat je in een SMOG-cursus of initiatie leert. Ze vervangen die niet."
        )
        Link("Bekijk het cursusaanbod", destination: API.courses)
      }
      .frame(maxWidth: 700, alignment: .leading)
      .padding()
      .frame(maxWidth: .infinity)
    }
    .navigationTitle(gesture.name)
    .toolbar {
      FavoriteButton(slug: gesture.slug)
      AddToListMenu(slug: gesture.slug)
      ShareLink("Gebaar delen", item: API.site.appending(path: "gestures/\(gesture.slug)"))
    }
  }

  @ViewBuilder private func section(_ title: LocalizedStringKey, _ items: [String]) -> some View {
    if !items.isEmpty {
      VStack(alignment: .leading) {
        Text(title).font(.headline).accessibilityAddTraits(.isHeader)
        // One per line: a category name can have a comma in it.
        ForEach(items, id: \.self) { Text($0) }
      }
    }
  }
}
