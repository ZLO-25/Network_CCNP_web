# NOC 值班台：CCNP ENCOR 350-401

用一張公司網路拓樸學 CCNP。點設備、處理工單、答題、在模擬 CLI 裡修好網路。

每天只要按首頁的「開始」，網站會自動接下一步：
```
速記卡 -> 複習到期題 -> 工單新題（答完在拓樸播放觀念）-> LAB -> 模擬考（第二階段起）
```

題庫內容以 AES-256-GCM 加密，這個 repo 裡沒有可讀的題目。沒有密碼只看得到登入畫面。

## 本機執行
不需要安裝套件或建置。解密功能只能在 `https` 或 `localhost` 使用。
```
python3 -m http.server 8000     # 開 http://localhost:8000
npm test                        # 計畫、進度、LAB 與 CLI 模擬器的測試（Node 22）
```

## 結構
```
index.html  css/  fonts/
js/app.js             登入、選單、換頁
js/crypto.js          密碼 -> 金鑰 -> 解密
js/store.js           進度、間隔複習、每日計畫、速記卡（存在瀏覽器）
js/today.js           今天的步驟清單，以及每一頁「下一步」按鈕要去哪裡
js/topology-map.js    公司拓樸；js/canvas.js 畫圖與封包動畫；js/chassis.js 設備面板
js/quiz.js            單選、複選、拖拉配對
js/labs.js            21 個 LAB；js/explain.js 逐步示範時每行指令的說明
js/sim/               CLI 模擬器：grammar（指令）、cli（模式與設定）、net（STP、OSPF、BGP、NAT…）、show（輸出）
js/views/             各個頁面；scene.js 是題目旁邊的拓樸動畫
content/              加密後的題庫、圖片與 key.json
```

## 授權
字型 IBM Plex 採 SIL OFL 1.1（`fonts/LICENSE-OFL.txt`）。Cisco、CCNP 是 Cisco Systems 的商標，本站與 Cisco 無關。
