/* Three.js r160 — ES module shim.
   السبب: حزمة three.module.js الكاملة (1.27MB) فشل رفعها من واجهة GitHub في المتصفح.
   الملف ده بيعيد تصدير نفس نسخة r160 من jsDelivr، فباقي الملفات بتفضل بتعمل
   import من './three.module.js' زي ما هي.
   لو المشروع اترفع بـgit في أي وقت، استبدل الملف ده بنسخة vendor/three.module.js المحلية. */
export * from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
