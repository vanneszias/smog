import SwiftUI

/// A lesson of any teacher. You can only look.
struct LessonView: View {
  let id: Lesson.ID

  @Environment(Account.self) private var account

  var body: some View {
    if let lesson = account.lessons?.first(where: { $0.id == id }) {
      ReadOnlyList(notes: lesson.notes, slugs: lesson.gestures)
        .navigationTitle(lesson.name)
        .refreshable { await account.refresh() }
    } else {
      ContentUnavailableView("Dit bestaat niet meer.", systemImage: "list.bullet")
    }
  }
}
