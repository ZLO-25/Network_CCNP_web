# NOC 值班台：CCNP ENCOR 350-401

用一張公司網路拓樸學 CCNP。點設備、處理工單、答題、在模擬 CLI 裡修好網路。

題庫內容以 AES-256-GCM 加密，這個 repo 裡沒有可讀的題目。沒有密碼只看得到登入畫面。

## 本機執行
不需要安裝套件或建置。解密功能只能在 `https` 或 `localhost` 使用。
```
python3 -m http.server 8000     # 開 http://localhost:8000
npm test                        # LAB 與 CLI 模擬器的測試（Node 22）
```

## 結構
```
index.html  css/  fonts/
js/app.js             登入、選單、換頁
js/crypto.js          密碼 -> 金鑰 -> 解密
js/store.js           進度、間隔複習、30 天計畫（存在瀏覽器）
js/topology-map.js    公司拓樸；js/canvas.js 畫圖與封包動畫；js/chassis.js 設備面板
js/quiz.js            單選、複選、拖拉配對
js/labs.js            21 個 LAB
js/sim/               CLI 模擬器：grammar（指令）、cli（模式與設定）、net（STP、OSPF、BGP、NAT…）、show（輸出）
js/views/             各個頁面
content/              加密後的題庫、圖片與 key.json
```

## 授權
字型 IBM Plex 採 SIL OFL 1.1（`fonts/LICENSE-OFL.txt`）。Cisco、CCNP 是 Cisco Systems 的商標，本站與 Cisco 無關。
