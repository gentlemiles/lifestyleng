# LifestyleNG Media & WebP Asset Guidelines

**Repository:** `lifestyleng` (`lifestyleng.org`)  
**Storage Architecture:** Static Git-committed assets under `public/images/` served directly by Hostinger's Node.js standalone server / CDN.

> **Why WebP & Static `public/images/`?**  
> Converting all store imagery to **WebP** shrinks file sizes by **60–80%** compared to raw phone JPEGs/PNGs. Keeping optimized assets in `public/images/` avoids database bloat, protects **Neon Free Tier** limits (1 GB storage, 5 GB/mo egress), keeps Git clones fast, and loads crisply on Nigerian mobile networks.

---

## 1. Target Image Specifications by Division

| Division / Use Case | Folder Path | Aspect Ratio | Dimensions | Max Target Size | Naming Convention |
| --- | --- | --- | --- | --- | --- |
| **Lifestyle Connectivity (MTN Devices)** | `public/images/connectivity/` | `1:1` (Square) | `1080 × 1080 px` | `< 120 KB` | `mtn-<device-slug>-01.webp` (e.g. `mtn-5g-router-studio-01.webp`) |
| **Lifestyle Collections (Fashion & Retail)** | `public/images/products/` | `4:5` (Portrait) or `1:1` | `1080 × 1350 px` or `1080 × 1080 px` | `< 150 KB` | `<item-slug>-<view>.webp` (e.g. `wuye-senator-kaftan-front.webp`) |
| **Lifestyle Home (Apartments & Rooms)** | `public/images/stays/` | `16:10` or `4:3` (Landscape) | `1600 × 1000 px` | `< 200 KB` | `<property>/<room-slug>.webp` (e.g. `prince-and-princess/master-suite.webp`) |
| **Lifestyle Logistics (Car Hire Fleet)** | `public/images/fleet/` | `16:10` (Landscape) | `1440 × 900 px` | `< 180 KB` | `<vehicle-slug>-01.webp` (e.g. `toyota-prado-txl-01.webp`) |
| **Hero & Page Banners** | `public/images/pages/` | `16:9` (Widescreen) | `1920 × 1080 px` | `< 220 KB` | `<page-slug>-hero.webp` (e.g. `connectivity-hero.webp`) |

- **Hard ceiling:** Never commit any image larger than **`250 KB`**.
- **Filenames:** Strictly lowercase `a-z`, `0-9`, and hyphens (`-`). No spaces, no uppercase letters, and no special characters.
- **Database Base64 Guard:** The `/admin` CMS blocks inline Base64 data URIs above `100 KB` (`src/lib/validations/contracts.ts`). Always commit assets to `public/images/` and select them in the **Media Picker**.

---

## 2. Visual Quality Gate (Mandatory Before Commit)

Every product, device, apartment, and vehicle photo MUST pass these four checks before entering Git:

1. **Zero Third-Party Watermarks:** Never commit photos carrying **Jiji**, classifieds, reseller phone numbers, or stock-agency watermarks. Shoot clean original photos or use official studio assets.
2. **Crop Screenshot & Search Icons:** Remove Google Lens icons, phone status bars, WhatsApp crop bars, or black letterbox strips before exporting.
3. **Strip EXIF & GPS Metadata:** Always strip camera EXIF and GPS coordinates during conversion so customer/warehouse location data is never exposed.
4. **Clean Framing:** Center the device or garment on a bright, uncluttered background (`#F5F5F7` or crisp white for MTN routers/MiFis) so cards look consistent across the storefront.

---

## 3. Recommended Fast Conversion Tools

| Tool | Best For | Recommended Settings |
| --- | --- | --- |
| **[Squoosh.app](https://squoosh.app)** | Single product/hero photos in browser | Format: **WebP**, Quality: **78–82%**, Resize to target px, EXIF stripped automatically |
| **[XnConvert](https://www.xnview.com/en/xnconvert/)** | Batch-converting a whole folder on Windows | Actions: Resize (Fit) + Remove Metadata → Output: **WEBP** at quality **80%** |
| **[Birme.net](https://www.birme.net/)** | Bulk cropping + resizing to `1080×1080` or `1600×1000` | Enable Auto-Focal Crop, Output Format: **WebP (80%)** |

---

## 4. Pre-Commit Verification Commands (Windows PowerShell 5.1)

Run the built-in Node audit script before committing any new images:

```powershell
# Full readable audit table (flags >250 KB, bad filenames, and non-WebP files)
pnpm media:check

# Strict mode (exits non-zero if any oversized file or invalid filename is found)
node scripts/check-media.mjs --strict
```

### Quick Raw PowerShell Checks

1. **Check for oversized files (`> 250 KB`) or filenames with spaces / uppercase letters:**
```powershell
Get-ChildItem -Path .\public\images -Recurse -File |
  Where-Object {
    $_.Name -ne '.gitkeep' -and (
      $_.Length -gt 256000 -or
      $_.Name -match '\s' -or
      $_.Name -cmatch '[A-Z]'
    )
  } |
  Select-Object FullName, @{Name='KB';Expression={[math]::Round($_.Length/1KB,1)}}
```

2. **Check for unoptimized `.jpg` / `.jpeg` / `.png` files (excluding brand logos `lcn-*.png`):**
```powershell
Get-ChildItem -Path .\public\images -Recurse -File |
  Where-Object {
    $_.Extension -match '^\.(jpg|jpeg|png)$' -and
    $_.Name -notmatch '^lcn-.*\.png$' -and
    $_.Name -notmatch '^favicon\.'
  } |
  Select-Object FullName, @{Name='KB';Expression={[math]::Round($_.Length/1KB,1)}}
```

---

## 5. Adding New Images to `/admin`

1. Convert and optimize the image to `.webp` using the table in Section 1.
2. Save it inside the matching subfolder under `public/images/` (for example, `public/images/connectivity/mtn-5g-mifi-01.webp`).
3. Run `pnpm media:check` to verify size and filename hygiene.
4. Commit and push to GitHub:
   ```powershell
   git add public/images/connectivity/mtn-5g-mifi-01.webp
   git commit -m "chore(media): add optimized MTN 5G Pocket MiFi WebP photo"
   git push origin main
   ```
5. After Hostinger finishes deploying, open **`/admin`** (e.g., `/admin/mtn`, `/admin/products`, `/admin/stays`, or `/admin/logistics`) and pick the file directly from the **Media Picker** under its folder tab.
