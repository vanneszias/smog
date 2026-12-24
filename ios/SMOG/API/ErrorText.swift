import Foundation

extension Error {
  /// What we tell the person.
  var text: LocalizedStringResource {
    switch (self as? APIError)?.code {
    case "signed_out": "Log eerst in."
    case "wrong_code": "Deze code werkt niet. Kijk hem na of vraag een nieuwe."
    case "too_many": "Te veel pogingen. Wacht 10 minuten."
    case "not_found": "Dit bestaat niet meer."
    case "too_many_lists": "Je kunt 100 lijsten hebben. Verwijder er eerst een."
    case "list_full": "Deze lijst is vol. Er passen 500 gebaren in."
    case "list_changed": "De lijst is intussen veranderd. Probeer het opnieuw."
    case "last_admin": "Je bent de laatste beheerder. Maak eerst iemand anders beheerder."
    case nil where self is URLError && (self as? URLError)?.code != .badServerResponse:
      "Dat lukte niet. Kijk of je internet hebt en probeer opnieuw."
    default: "Dat lukte niet. Probeer het opnieuw."
    }
  }
}
