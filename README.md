# EchoCord — Cihaz İçi Sunuculu Sesli & Yazılı İletişim Uygulaması

**EchoCord**, merkezi bir bulut sunucusuna ihtiyaç duymadan **sunucu sistemini doğrudan odayı/aramayı başlatan kişinin (Host) cihazında çalıştıran**, Discord benzeri masaüstü sesli ve yazılı iletişim uygulamasıdır.

## Öne Çıkan Özellikler
- **Cihaz İçi Sunucu (Host-as-Server):** Odayı kuran kişinin bilgisayarında hem yerel WebSocket sunucusu hem de P2P davet dinleyicisi aynı anda çalışır.
- **Çift Bağlantı Modu:**
  - **Port Açmadan Davet Kodu (`EC-XXXX-XXXX`):** Farklı ağlardaki arkadaşlarınız modem ayarı yapmadan WebRTC P2P üzerinden doğrudan bağlanır.
  - **Doğrudan `IP:Port` (`192.168.1.x:9753`):** Yerel ağ (LAN), Tailscale veya Radmin VPN üzerinden doğrudan düşük gecikmeli bağlantı.
- **Çoklu Metin & Ses Kanalları:** `#metin` ve `🔊 ses` kanalları oluşturma, kanal geçmişi senkronizasyonu.
- **WebRTC Opus Ses & Bas-Konuş (Push-to-Talk):** Yankı/gürültü engelleme, özelleştirilebilir Bas-Konuş kısayol tuşu, konuşan kişide yeşil halka.
- **Kişi Bazlı Ses Kontrolü (`%0 - %200`):** Sağ panelden her kullanıcının sesini ayrı ayrı kısma veya `%200`'e kadar yükseltme (Web Audio `GainNode`).

## Çalıştırma

### Hızlı Başlatma (Çift Tıkla)
Klasördeki **`Baslat.bat`** dosyasına çift tıklayarak masaüstü uygulamasını doğrudan açabilirsiniz.

### Geliştirici Komutları
```powershell
npm.cmd run dev        # Canlı geliştirme modu
npm.cmd run typecheck  # TypeScript tip kontrolü
npm.cmd run build      # Üretim derlemesi (out/ klasörü)
npm.cmd start          # Derlenmiş uygulamayı başlatır
```
