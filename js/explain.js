// One line of plain language for every command that appears in a lab solution. First match wins.
const R = [
  [/^configure terminal$/, '進入全域設定模式。所有設定都從這裡開始。'], [/^end$/, '離開設定模式，回到 #。'], [/^exit-address-family$/, '離開 address-family，回到 VRF 設定。'],
  [/^no shutdown$/, '重新啟用介面。err-disabled 的埠要先 shutdown 再 no shutdown 才會恢復。'], [/^shutdown$/, '先把介面關掉。'],
  [/^interface range /, '同時設定多個介面，確保成員設定一致。'], [/^interface vlan /, '進入 SVI：VLAN 的三層閘道介面。'], [/^interface port-channel /, '進入 port-channel。在這裡改，會同步到所有成員埠。'], [/^interface tunnel /, '進入隧道介面。'], [/^interface lo/, '進入 loopback：不會斷線的邏輯介面。'], [/^interface /, '進入這個介面來設定。'],
  // ACL
  [/^ip access-list extended /, '進入延伸 ACL：可比對來源、目的和埠。'], [/^ip access-list standard /, '建立標準 ACL：只看來源。'], [/^no \d+$/, '用序號刪掉寫錯的那一條，其他規則不受影響。'], [/^no access-list /, '刪掉整份舊的編號式 ACL。'], [/^access-list 1 permit /, '定義哪些內部位址可以被轉換。0.0.0.255 代表一個 /24。'],
  [/^\d+ deny /, '序號比較小，會先比對：先擋掉這台主機。'], [/^\d+ permit tcp host \S+ eq /, 'eq 80 寫在來源後面，代表比對「來源埠」80，也就是伺服器的回應。'], [/^permit icmp /, '在 CoPP 裡，permit 的意思是「選中這類流量」，不是放行。'], [/^permit tcp any any eq 22$/, '選中 SSH（TCP 22）流量。'], [/^permit host /, '只允許這台管理主機。結尾的隱含 deny 會擋掉其他人。'],
  // FHRP, tracking, IP SLA
  [/^track \d+ interface /, '建立追蹤物件，盯著這個介面的 line-protocol。'], [/^track \d+ ip sla /, '追蹤 SLA 的結果：ping 得到就是 up。'], [/^standby \d+ preempt/, '允許搶回 Active。HSRP 預設不搶。'], [/^standby \d+ track /, '追蹤物件 down 時，priority 扣這個分數。'],
  [/^ip sla schedule /, '啟動 SLA。沒有這一行，SLA 不會開始跑。'], [/^ip sla \d+$/, '建立一個 IP SLA 探測。'], [/^icmp-echo /, '定期 ping 遠端，用這個介面的 IP 當來源。從哪裡出去仍由路由表決定。'], [/^frequency /, '每幾秒探測一次。'],
  [/^no ip route /, '先移除沒有綁 track 的舊路由，再加上有綁的，避免舊的留著。'], [/^ip route 0\.0\.0\.0 .* track /, '主要預設路由綁上 track：探測失敗就自動移除，換浮動靜態路由接手。'], [/^ip route vrf .* global$/, '讓 VRF 裡的主機借用 global 路由表的下一跳，這是路由洩漏的去程。'], [/^ip route /, '在 global 路由表指回 VRF 的介面，這是路由洩漏的回程。'],
  // Programmability
  [/^username /, '建立本機帳號。secret 會用雜湊保存。'], [/^netconf-yang$/, '開啟 NETCONF（SSH，TCP 830）。'], [/^restconf$/, '開啟 RESTCONF。還需要 HTTPS 伺服器才連得上。'], [/^no ip http server$/, '關掉明文 HTTP。'], [/^ip http secure-server$/, '開啟 HTTPS（TCP 443），RESTCONF 靠它傳輸。'], [/^ip http authentication local$/, 'HTTP／HTTPS 登入時使用本機帳號。'],
  // Switching
  [/^vlan /, '建立 VLAN。'], [/^remote-span$/, '把這個 VLAN 標成 RSPAN 專用，用來運送鏡像流量。'], [/^monitor session \d+ source remote /, '從 RSPAN VLAN 收鏡像流量。'], [/^monitor session \d+ source /, '指定要被側錄的來源。沒寫方向就是雙向（both）。'], [/^monitor session \d+ destination remote /, '把鏡像流量送進 RSPAN VLAN，帶到另一台交換器。'], [/^monitor session \d+ destination /, '指定接分析儀的埠。'],
  [/^switchport trunk allowed vlan add /, '用 add 增加 VLAN。不寫 add 會把整份清單蓋掉。'], [/^switchport trunk allowed vlan /, '指定可以通過這條 trunk 的 VLAN，兩端要一致。'], [/^switchport trunk native vlan /, '設定 native VLAN，兩端必須相同。'], [/^switchport nonegotiate$/, '關閉 DTP，不再協商。'], [/^switchport mode trunk$/, '固定成 trunk，不靠 DTP 決定。'], [/^switchport access vlan /, '把 access 埠放進正確的 VLAN。'], [/^channel-group /, 'mode active 主動送 LACP。對端是 active 或 passive 才能成束；對上 on 或 PAgP 都不行。'],
  [/^spanning-tree vlan \d+ root primary$/, '自動把 priority 調低，成為這個 VLAN 的 root。'], [/^spanning-tree vlan \d+ root secondary$/, '成為備援 root（priority 28672）。'], [/^spanning-tree mode /, '改用 Rapid PVST+，收斂更快。'], [/^no spanning-tree bpduguard/, '這個埠接的是交換器，本來就會收到 BPDU，所以要拿掉 BPDU Guard。'], [/^no spanning-tree portfast/, '接交換器的埠不該用 PortFast。'], [/^spanning-tree portfast$/, '接電腦的埠立刻進入 forwarding。'], [/^spanning-tree bpduguard enable$/, '收到 BPDU 就關埠，防止有人私接交換器。'],
  // Device access
  [/^ip domain name /, '產生 RSA 金鑰前必須先有網域名稱。'], [/^crypto key generate rsa/, '產生 SSH 要用的金鑰。'], [/^ip ssh version 2$/, '只用 SSHv2。'], [/^aaa new-model$/, '啟用 AAA。'], [/^aaa authentication login /, '登入先問 RADIUS；伺服器沒回應才改用本機帳號。'], [/^line vty /, '進入遠端登入的 line。'], [/^login authentication /, '在這條 line 套用具名清單，不套就不會生效。'], [/^transport input ssh$/, '只收 SSH，Telnet 會被拒絕。'], [/^access-class /, '限制誰可以連進 VTY。介面用 access-group，line 用 access-class。'], [/^exec-timeout /, '閒置 5 分 0 秒自動登出。'],
  // OSPF
  [/^no ip ospf hello-interval$/, '恢復預設 hello 10 秒。兩端的 hello／dead 必須相同。'], [/^ip ospf network point-to-point$/, '改成點對點，不選 DR。用在 loopback 上時，會以真正的遮罩宣告。'], [/^ip ospf priority 0$/, 'priority 0 代表不參加 DR 選舉。'], [/^router ospf /, '進入 OSPF 設定。process ID 只在本機有效。'], [/^no passive-interface /, '讓介面送 Hello。passive 的介面建不起鄰居。'], [/^no ip mtu$/, '恢復預設 MTU。兩端不同會卡在 EXSTART／EXCHANGE。'], [/^no network 0\.0\.0\.0 /, '拿掉「全部介面都跑 OSPF」，避免把隧道的目的地也宣告進去。'], [/^no network \S+ \S+ area /, '移除寫錯 area 的宣告。'], [/^network \S+ \S+ area /, '讓這個網段的介面跑 OSPF。兩端的 area 要相同。'], [/^area \d+ range /, '在 ABR 匯總。area 編號寫路由的來源區。'],
  // BGP
  [/^router bgp /, '進入 BGP。這裡寫自己的 AS。'], [/^neighbor \S+ remote-as /, 'remote-as 寫對方的 AS。'], [/^neighbor \S+ update-source /, '用 loopback 當來源，才對得上鄰居設定的 IP。'], [/^neighbor \S+ next-hop-self$/, '把下一跳改成自己，iBGP 鄰居才到得了外部路由。'], [/^neighbor \S+ route-map \S+ in$/, '對收進來的路由套用政策，影響自己怎麼出去。'], [/^neighbor \S+ route-map \S+ out$/, '對送出去的路由套用政策，影響別人怎麼進來。'], [/^no network \S+ mask /, '移除遮罩寫錯的宣告。'], [/^network \S+ mask /, '前綴和遮罩要和路由表完全相同才會宣告。'], [/^route-map /, '建立政策。permit 10 沒有 match，代表全部符合。'], [/^set local-preference /, '數字越大越優先，整個 AS 都會照著走。預設 100。'], [/^set as-path prepend /, '重複自己的 AS，讓這條路看起來比較長，其他 AS 比較不會走。'],
  // QoS / CoPP
  [/^class-map /, 'MQC 第一步：分類。'], [/^match access-group /, '用 ACL 選出要管的流量。'], [/^policy-map /, 'MQC 第二步：決定怎麼處理。'], [/^class /, '選擇要處理的類別。'], [/^police /, '限速（單位 bps）：速率內放行，超過就丟。'], [/^control-plane$/, '進入控制平面，也就是送給 CPU 的流量。'], [/^service-policy input /, 'MQC 第三步：套用。input 保護進到 CPU 的流量。'],
  // NAT
  [/^ip nat inside source static /, '靜態一對一：外面連這個公有 IP，就會轉到內部伺服器。'], [/^ip nat outside$/, '標出對外的介面。inside 和 outside 缺一個就不會轉換。'],
  // NTP, syslog
  [/^ntp authentication-key /, '定義驗證金鑰，兩端的編號和內容要相同。'], [/^ntp authenticate$/, '開啟 NTP 驗證。'], [/^ntp trusted-key /, '指定信任哪一把金鑰。'], [/^ntp server /, '指定時間來源，並使用這把金鑰驗證。'], [/^logging host /, '把 log 送到 Syslog 伺服器（UDP 514）。'], [/^logging trap warnings$/, '只送等級 0 到 4。數字越小越嚴重。'], [/^service timestamps /, 'log 加上日期時間，精確到毫秒。'],
  // Tunnels
  [/^tunnel destination /, '改成對方正確的公網 IP。'], [/^ip mtu 1400$/, '預留 GRE 和 IPsec 的標頭空間，避免切片。'], [/^ip tcp adjust-mss /, '讓 TCP 一開始就用比較小的區段。MSS ＝ MTU − 40。'],
  // VRF
  [/^vrf definition /, '建立一張獨立的路由表。'], [/^rd /, 'RD 讓重疊的位址變唯一。'], [/^address-family ipv4$/, '啟用 IPv4，介面才能在這個 VRF 設 IP。'], [/^vrf forwarding /, '把介面放進 VRF。這會清掉原本的 IP。'], [/^ip address /, '補回剛剛被清掉的 IP。'],
  // NetFlow
  [/^flow record /, '第一塊 record：要看哪些欄位。'], [/^match ipv4 /, '用這個欄位區分不同的流。'], [/^collect counter /, '每條流要累計的數字。'], [/^flow exporter /, '第二塊 exporter：要送去哪。'], [/^destination /, 'collector 的 IP。'], [/^transport udp /, 'NetFlow 用 UDP 傳送，埠號要和 collector 相同。'], [/^export-protocol /, '選擇匯出格式。'], [/^flow monitor /, '第三塊 monitor：把 record 和 exporter 組起來。'], [/^record /, '指定要用的 record。'], [/^exporter /, '指定要用的 exporter。'], [/^cache timeout active /, '長時間的流每 60 秒先回報一次。'], [/^ip flow monitor /, '套到介面上才會開始統計。'],
  // EEM
  [/^event manager applet /, '建立一個 EEM applet。'], [/^event syslog pattern /, '觸發條件：log 出現這段文字。'], [/^event none$/, '沒有自動觸發，只能手動執行。'], [/^action \S+ cli command /, '依編號順序執行 CLI 指令。applet 要自己先 enable 和 configure terminal。'], [/^action \S+ syslog msg /, '送出一筆自訂 log。'], [/^event manager run /, '手動執行這個 applet。'],
];
export const explain = line => R.find(([re]) => re.test(line))?.[1] || '';
