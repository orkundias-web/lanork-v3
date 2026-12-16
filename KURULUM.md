# Lanork — Kurulum ve Android APK Rehberi

**Lanork**, İngilizce (EN) ve Almanca (DE) öğrenmek için 21 özgün hikâye (A1–C2, 504 cümle × 3 zaman), dokunarak anadilde Türkçe kelime çevirisi (7.009 kelime), kelime defteri ve çift motorlu ses sistemi içeren bir web/PWA + Android uygulamasıdır.

## 1. En Kolay Yol: Kodsuz Android APK (Cloudflare Pages + PWABuilder)
1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Upload assets** bölümüne gidin.
2. Proje adı olarak örneğin `lanork` yazın ve bu paketteki **`www`** klasörünü sürükleyip yükleyin (**Deploy site**).
3. Size verilen `https://lanork.pages.dev` adresini açın; telefonda Chrome menüsünden **Ana Ekrana Ekle** diyerek anında uygulama gibi kurabilirsiniz.
4. Gerçek `.apk` dosyası almak için [pwabuilder.com](https://www.pwabuilder.com/) sitesine `https://lanork.pages.dev` adresini yapıştırın → **Package for Stores** → **Android** → **Download Package** ile APK'nızı indirin.

## 2. Yerel Bilgisayardan Capacitor ile APK Derleme
Bilgisayarınızda Node.js (v18+), Java JDK 17 ve Android Studio kuruluysa proje kök klasöründe:
- **Windows:** `build-apk.bat` dosyasına çift tıklayın.
- **macOS / Linux:** `bash build-apk.sh` komutunu çalıştırın.

Çıktı APK konumu: `android/app/build/outputs/apk/debug/app-debug.apk`
