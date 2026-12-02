# Çengel Usta — Android APK & Google Play Store Yayın Rehberi

Proje, **Capacitor 6** ve **Android API 35** hedefli olarak hem test `.apk` hem de Google Play Store imzalı `.aab` üretimine hazır hâle getirildi.

---

## 1. Uygulama Kimliği ve İletişim Bilgileri (Hazır)
- **Paket Adı (`appId`):** `com.memosgames.cengelustasi` ([capacitor.config.json](capacitor.config.json))
- **Destek E-postası:** `memosgame.destek@gmail.com` ([privacy.html](privacy.html))

---

## 2. Gizlilik Politikası URL'sini Ücretsiz Yayınlama (GitHub Pages)
1. Projeyi GitHub'da bir repoya yükle.
2. GitHub repo ayarlarında **Settings → Pages → Branch: `main` / `/ (root)` → Save** yap.
3. 1 dakika sonra gizlilik politikan şu adreste yayına girer:
   `https://<kullanici-adin>.github.io/<repo-adin>/privacy.html`
4. Bu URL'yi Google Play Console → **Uygulama içeriği → Gizlilik politikası** alanına yapıştır.

---

## 3. Yöntem A — Kurulumsuz Bulutta Test APK Üretme (~3 dk)
1. Projeyi GitHub'a yüklediğinde **Actions → Android APK Derle (Capacitor)** otomatik çalışır.
2. İşlem bitince alt taraftaki **Artifacts → `CengelUsta-Android-APK`** dosyasını indir ve içindeki `app-debug.apk` dosyasını Android telefonuna kur.

---

## 4. Google Play Store İçin İmzalı Release `.aab` Üretme

### Adım 4.1: İmza Anahtarı (Keystore) Oluşturma
Java JDK 17 kurulu bir bilgisayarda şu betiği çalıştır:
```powershell
powershell -ExecutionPolicy Bypass -File "c:\AntiGravity Projeler\cengel-bulmaca\scripts\generate_keystore.ps1"
```
Bu işlem `dist\cengel-usta-release.jks` dosyasını ve GitHub için Base64 metnini (`dist\ANDROID_KEYSTORE_BASE64.txt`) oluşturur.
> **ÇOK ÖNEMLİ:** `.jks` dosyasını ve şifreni güvenli bir yerde (USB/bulut yedek) sakla. Kaybolursa Play Store'daki uygulamana güncelleme atamazsın. `.jks` dosyası `.gitignore` ile korunur; asla GitHub'a yükleme!

### Adım 4.2: GitHub Secrets Ekle ve Bulutta İmzalı `.aab` Al
GitHub reponda **Settings → Secrets and variables → Actions → New repository secret** kısmına şu 4 değeri ekle:
- `ANDROID_KEYSTORE_BASE64`: `dist\ANDROID_KEYSTORE_BASE64.txt` içeriği
- `ANDROID_KEYSTORE_PASSWORD`: Belirlediğin keystore şifresi
- `ANDROID_KEY_ALIAS`: `cengelusta`
- `ANDROID_KEY_PASSWORD`: Anahtar şifresi

Ardından **Actions → Google Play Release AAB & APK Derle → Run workflow** tıkla:
- `version_code`: `1` (sonraki her güncellemede `2`, `3`...)
- `version_name`: `1.0.0`

Bitince **Artifacts** altından **`CengelUsta-PlayStore-AAB-v1.0.0`** paketini indir → içindeki `app-release.aab` dosyası doğrudan Google Play Console'a yüklenmeye hazırdır!

---

## 5. Google Play Console Yükleme Özeti
1. [Google Play Console](https://play.google.com/console) geliştirici hesabını aç (**\$25** tek seferlik).
2. **Uygulama Oluştur** → Hazır Türkçe açıklamaları `store-assets/PLAY_STORE_METINLERI.md` dosyasından kopyala.
3. Görselleri yükle:
   - İkon: `icon-512.png`
   - Özellik Grafiği: `store-assets/feature-graphic-1024x500.png`
   - 2–4 telefon ekran görüntüsü
4. **Kapalı Test** kanalına `app-release.aab` yükle (yeni bireysel hesaplarda en az 12 testçi / 14 gün kuralını tamamla), ardından **Üretim (Production)** kanalından yayına gönder!
