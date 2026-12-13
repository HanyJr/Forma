import Foundation
import UIKit

/// Progress photos: JPEG files in Documents/Photos (visible in the Files app under "Forma").
/// Same file names as earlier versions (`<id>_f.jpg` full size, `<id>_t.jpg` thumbnail), so old photos keep working.
enum PhotoStore {
    static var dir: URL {
        let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("Photos", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }
    private static func safe(_ name: String?) -> URL? {
        guard let name, name.range(of: "^[A-Za-z0-9_-]{4,48}$", options: .regularExpression) != nil else { return nil }
        return dir.appendingPathComponent(name + ".jpg")
    }
    static func url(id: String, thumb: Bool) -> URL? { safe(id + (thumb ? "_t" : "_f")) }

    private static let cache = NSCache<NSString, UIImage>()
    static func image(id: String, thumb: Bool) -> UIImage? {
        let key = (id + (thumb ? "_t" : "_f")) as NSString
        if let hit = cache.object(forKey: key) { return hit }
        guard let u = url(id: id, thumb: thumb), let img = UIImage(contentsOfFile: u.path) else { return nil }
        cache.setObject(img, forKey: key)
        return img
    }

    /// Save a photo: full image (long edge 1600 px) + thumbnail (480 px). Returns the new id.
    static func save(_ image: UIImage) -> String? {
        let id = String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16)).lowercased()
        guard let full = resized(image, edge: 1600).jpegData(compressionQuality: 0.85),
              let thumb = resized(image, edge: 480).jpegData(compressionQuality: 0.78),
              let fu = url(id: id, thumb: false), let tu = url(id: id, thumb: true) else { return nil }
        do { try full.write(to: fu, options: .atomic); try thumb.write(to: tu, options: .atomic) } catch { return nil }
        return id
    }

    static func delete(name: String?) {
        if let u = safe(name) { try? FileManager.default.removeItem(at: u) }
        if let name { cache.removeObject(forKey: name as NSString) }
    }
    static func delete(id: String) { delete(name: id + "_f"); delete(name: id + "_t") }
    static func deleteAll() { try? FileManager.default.removeItem(at: dir); cache.removeAllObjects() }

    static func resized(_ img: UIImage, edge: CGFloat) -> UIImage {
        let s = min(1, edge / max(img.size.width, img.size.height))
        let size = CGSize(width: (img.size.width * s).rounded(), height: (img.size.height * s).rounded())
        let fmt = UIGraphicsImageRendererFormat.default()
        fmt.scale = 1
        return UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
    }
}
