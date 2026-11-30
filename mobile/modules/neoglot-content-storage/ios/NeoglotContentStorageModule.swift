import ExpoModulesCore
import Foundation

// Downloaded course packs and catalogs live in Documents so iOS never purges
// them, but they can be downloaded again, so they must stay out of iCloud and
// device backups (multilingual phase 4, step 5).
public final class NeoglotContentStorageModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NeoglotContentStorage")

    Function("excludeFromBackup") { (uri: String) -> Bool in
      guard var url = URL(string: uri), url.isFileURL else { return false }
      try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try url.setResourceValues(values)
      return try url.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup == true
    }
  }
}
