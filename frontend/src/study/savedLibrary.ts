import type { StudyLibrary } from "@ttapp/shared";
import { STUDY_LIBRARIES } from "@ttapp/shared";

// Which library this phone looked at last, so the page opens where the member left off.
const SAVED_LIBRARY = "studyLibrary";

export function savedLibrary(): StudyLibrary {
  try {
    const saved = localStorage.getItem(SAVED_LIBRARY);
    return STUDY_LIBRARIES.find((library) => library === saved) ?? "orbach";
  } catch {
    return "orbach";
  }
}

export function saveLibrary(library: StudyLibrary) {
  try {
    localStorage.setItem(SAVED_LIBRARY, library);
  } catch {
    // Private browsing can refuse storage; the choice just isn't remembered.
  }
}
