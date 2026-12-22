// The practice company network. Node ids are used by the ticket scenes.
export const VIEW = [1240, 890];
export const ZONES = [
  { x: 16, y: 20, w: 416, h: 142, t: 'SD-WAN 控制器', e: 'SD-WAN controllers' }, { x: 870, y: 40, w: 354, h: 270, t: '分點', e: 'Branch' },
  { x: 236, y: 274, w: 570, h: 268, t: '總部核心', e: 'HQ core' }, { x: 16, y: 600, w: 790, h: 274, t: '存取層', e: 'Access' }, { x: 830, y: 384, w: 394, h: 490, t: '資料中心與管理網段', e: 'Data center, management' }];
const n = (id, kind, x, y, label, model, w, h, ports) => ({ id, kind, x, y, label, model, w, h, n: ports });
export const NODES = [
  n('vmanage', 'ctl', 86, 100, 'vManage', '', 104, 26), n('vsmart', 'ctl', 224, 100, 'vSmart', '', 104, 26), n('vbond', 'ctl', 362, 100, 'vBond', '', 104, 26),
  n('ispA', 'cloud', 470, 212, 'ISP A', '', 118, 62), n('ispB', 'cloud', 724, 206, 'ISP B', '', 118, 62), n('inet', 'cloud', 596, 72, 'Internet', '', 134, 70),
  n('br1', 'rt', 990, 122, 'br1', 'C8200', 150, 36, 4), n('brsw', 'sw', 990, 238, 'brsw', 'C9200CX', 150, 36, 12), n('brpc', 'pc', 1160, 232, 'brpc', '', 0, 44),
  n('r1', 'rt', 380, 348, 'r1', 'C8300', 164, 38, 4), n('r2', 'rt', 660, 348, 'r2', 'C8300', 164, 38, 4),
  n('core1', 'sw', 380, 478, 'core1', 'C9500', 208, 44, 24), n('core2', 'sw', 660, 478, 'core2', 'C9500', 208, 44, 24),
  n('sw1', 'sw', 140, 700, 'sw1', 'C9300', 208, 44, 24), n('sw2', 'sw', 402, 700, 'sw2', 'C9300', 208, 44, 24), n('sw3', 'sw', 664, 700, 'sw3', 'C9300', 208, 44, 24),
  n('pc1', 'pc', 140, 808, 'pc1', '', 0, 48), n('pc2', 'pc', 402, 808, 'pc2', '', 0, 48),
  n('fw', 'fw', 930, 452, 'fw', '', 142, 36), n('dcsw', 'sw', 1090, 560, 'dcsw', 'C9300', 208, 44, 24),
  n('esxi', 'srv', 896, 690, 'ESXi', '', 112, 28), n('ise', 'srv', 1028, 690, 'ISE', '', 112, 28), n('catc', 'srv', 1160, 690, 'Catalyst Center', '', 112, 28),
  n('ops', 'pc', 966, 800, 'ops', '', 0, 42), n('ntp', 'srv', 896, 572, 'NTP', '', 112, 28), n('nms', 'srv', 1104, 804, 'NMS / Syslog', '', 112, 28)];
export const LINKS = [['vmanage', 'ispA', 1], ['vsmart', 'ispA', 1], ['vbond', 'ispA', 1], ['ispA', 'r1'], ['ispB', 'r2'], ['ispA', 'r2'], ['ispA', 'br1'], ['ispB', 'br1'], ['ispA', 'inet'], ['ispB', 'inet'], ['r1', 'r2'], ['r1', 'core1'], ['r1', 'core2'], ['r2', 'core1'], ['r2', 'core2'], ['core1', 'core2', 2],
  ['core1', 'sw1'], ['core1', 'sw2'], ['core1', 'sw3'], ['core2', 'sw1'], ['core2', 'sw2'], ['core2', 'sw3'], ['sw1', 'pc1'], ['sw2', 'pc2'], ['core2', 'fw'], ['fw', 'dcsw'], ['dcsw', 'esxi'], ['dcsw', 'ise'], ['dcsw', 'catc'], ['dcsw', 'ops'], ['dcsw', 'ntp'], ['dcsw', 'nms'], ['br1', 'brsw'], ['brsw', 'brpc']];
export const ABOUT = { vmanage: 'SD-WAN 管理平面：設定與監控都從這裡下。', vsmart: 'SD-WAN 控制平面：用 OMP 發布路由與政策。', vbond: 'SD-WAN 編排平面：驗證新設備，幫忙穿越 NAT。', ispA: '主要網際網路線路。', ispB: '備援網際網路線路。', inet: '公司外面的世界。', br1: '分點路由器：WAN Edge、ACL、Tunnel 的一端。', brsw: '分點交換器。', brpc: '分點使用者。', r1: '總部邊界路由器 1：BGP、NAT、IP SLA、CoPP。', r2: '總部邊界路由器 2：備援 BGP 出口。', core1: '核心交換器 1：HSRP Active、VLAN 10 的 STP root。', core2: '核心交換器 2：HSRP Standby、VLAN 20 的 STP root。', sw1: '存取交換器：接使用者，也是 SD-Access 的 Edge node。', sw2: '存取交換器：trunk、EtherChannel、BPDU Guard。', sw3: '存取交換器：SD-Access 的另一台 Edge node。', pc1: 'VLAN 10 的使用者。', pc2: 'VLAN 20 的使用者。', fw: '防火牆：總部與資料中心的邊界。', dcsw: '資料中心交換器。', esxi: '虛擬化主機：VM 與 vSwitch。', ise: '身分與存取控制：802.1X、TrustSec。', catc: 'Catalyst Center（前名 DNA Center）：控制器與 API。', ops: '你的工作站：寫腳本、呼叫 API。', ntp: '時間來源。', nms: '收 Syslog、SNMP、NetFlow。' };
