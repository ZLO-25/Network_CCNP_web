// Command grammar. "^" marks the end of the replace-key: a new line with the same key replaces the old one.
// Without "^" the whole line is the key (several may coexist). Parameters: <ip> <n:a-b> <w> <if> <line> <vlans>
import { isIp, ifLong } from './util.js';
const S = s => s.trim().split('\n').map(x => x.trim()).filter(Boolean);
const cross = (...l) => l.reduce((a, b) => a.flatMap(x => b.map(y => (x + ' ' + y).trim()))); // every combination of the parts
export const G = {
  config: S(`
hostname ^ <w>
interface <if>
interface range <line>
vlan <vlans>
router ospf <n:1-65535>
router ospf <n:1-65535> vrf <w>
router bgp <n:1-4294967295>
router eigrp <n:1-65535>
ip routing
ip cef
ip domain name ^ <w>
ip domain-name ^ <w>
ip domain lookup
ip name-server <ip>
ip route <ip> <ip> <ip>
ip route <ip> <ip> <ip> <n:1-255>
ip route <ip> <ip> <ip> track <n:1-1000>
ip route <ip> <ip> <ip> <n:1-255> track <n:1-1000>
ip route <ip> <ip> <if>
ip route <ip> <ip> <if> <n:1-255>
ip route <ip> <ip> <if> track <n:1-1000>
ip route <ip> <ip> <if> <ip>
ip route <ip> <ip> <if> <ip> <n:1-255>
ip route <ip> <ip> <if> <ip> track <n:1-1000>
ip route <ip> <ip> <if> <ip> <n:1-255> track <n:1-1000>
ip route vrf <w> <ip> <ip> <ip>
ip route vrf <w> <ip> <ip> <ip> <n:1-255>
ip route vrf <w> <ip> <ip> <ip> global
ip route vrf <w> <ip> <ip> <if>
ip route vrf <w> <ip> <ip> <if> <ip>
ip access-list resequence <w> <n:1-2147483647> <n:1-2147483647>
ip access-list extended <w>
ip access-list standard <w>
access-list <n:1-2699> <line>
route-map <w>
route-map <w> permit <n:0-65535>
route-map <w> deny <n:0-65535>
ip nat pool <w> ^ <ip> <ip> netmask <ip>
ip nat pool <w> ^ <ip> <ip> prefix-length <n:1-32>
ip nat inside source list <w> ^ interface <if> overload
ip nat inside source list <w> ^ interface <if>
ip nat inside source list <w> ^ pool <w>
ip nat inside source list <w> ^ pool <w> overload
ip nat inside source static <ip> <ip>
ip nat inside source static <ip> <ip> extendable
ip ssh version ^ <n:1-2>
ip ssh time-out ^ <n:1-120>
ip http server
ip http secure-server
ip http port ^ <n:1-65535>
ip http secure-port ^ <n:1-65535>
ip http authentication ^ local
ip http authentication ^ aaa
ip sla <n:1-2147483647>
ip sla schedule <n:1-2147483647> ^ start-time now
ip sla schedule <n:1-2147483647> ^ life forever start-time now
ip sla schedule <n:1-2147483647> ^ start-time now life forever
ip sla responder
ip vrf <w>
vrf definition <w>
track <n:1-1000> ip sla <n:1-2147483647>
track <n:1-1000> ip sla <n:1-2147483647> reachability
track <n:1-1000> ip sla <n:1-2147483647> state
track <n:1-1000> interface <if> line-protocol
track <n:1-1000> interface <if> ip routing
ip as-path access-list <n:1-500> permit <line>
ip as-path access-list <n:1-500> deny <line>
crypto key generate rsa
crypto key generate rsa modulus <n:360-4096>
crypto key generate rsa modulus <n:360-4096> label <w>
crypto key generate rsa label <w> modulus <n:360-4096>
crypto key generate rsa general-keys modulus <n:360-4096>
crypto key generate rsa general-keys label <w> modulus <n:360-4096>
crypto key zeroize rsa
username <w> ^ secret <line>
username <w> ^ password <line>
username <w> ^ privilege <n:0-15>
username <w> ^ privilege <n:0-15> secret <line>
username <w> ^ privilege <n:0-15> password <line>
username <w> ^ algorithm-type scrypt secret <line>
username <w> ^ privilege <n:0-15> algorithm-type scrypt secret <line>
enable secret ^ <line>
enable password ^ <line>
enable algorithm-type ^ scrypt secret <line>
service password-encryption
service timestamps log ^ datetime
service timestamps log ^ datetime msec
service timestamps log ^ datetime localtime
service timestamps log ^ datetime msec localtime
service timestamps log ^ datetime localtime msec
service timestamps log ^ datetime msec show-timezone
service timestamps log ^ datetime msec localtime show-timezone
service timestamps log ^ datetime localtime show-timezone msec
service timestamps log ^ datetime msec year
service timestamps debug ^ datetime
service timestamps debug ^ datetime msec
service timestamps debug ^ datetime localtime
service timestamps debug ^ datetime msec localtime
service timestamps debug ^ datetime localtime msec
service timestamps debug ^ datetime msec show-timezone
service timestamps debug ^ datetime msec localtime show-timezone
service timestamps debug ^ datetime localtime show-timezone msec
service timestamps debug ^ datetime msec year
aaa new-model
aaa authentication login <w> ^ <line>
aaa authorization exec <w> ^ <line>
aaa authorization console
aaa accounting <line>
aaa group server radius <w>
aaa session-id common
radius server <w>
line console <n:0-0>
line vty <n:0-15> <n:0-15>
line vty <n:0-15>
banner motd ^ <line>
spanning-tree mode ^ pvst
spanning-tree mode ^ rapid-pvst
spanning-tree mode ^ mst
spanning-tree vlan <vlans> priority ^ <n:0-61440>
spanning-tree vlan <vlans> root primary
spanning-tree vlan <vlans> root secondary
spanning-tree portfast default
spanning-tree portfast bpduguard default
spanning-tree portfast bpdufilter default
spanning-tree portfast edge default
spanning-tree portfast edge bpduguard default
errdisable recovery cause bpduguard
errdisable recovery cause all
errdisable recovery interval ^ <n:30-86400>
vtp domain ^ <w>
vtp mode ^ server
vtp mode ^ client
vtp mode ^ transparent
vtp mode ^ off
vtp pruning
monitor session <n:1-66> source interface <if>
monitor session <n:1-66> source interface <if> rx
monitor session <n:1-66> source interface <if> tx
monitor session <n:1-66> source interface <if> both
monitor session <n:1-66> source vlan <vlans>
monitor session <n:1-66> source vlan <vlans> rx
monitor session <n:1-66> source remote vlan <n:1-4094>
monitor session <n:1-66> destination interface ^ <if>
monitor session <n:1-66> destination interface ^ <if> encapsulation replicate
monitor session <n:1-66> destination remote vlan ^ <n:1-4094>
monitor session <n:1-66> filter vlan ^ <vlans>
monitor session <n:1-66> type erspan-source
monitor session <n:1-66> type erspan-destination
class-map <w>
class-map match-any <w>
class-map match-all <w>
policy-map <w>
control-plane
ntp server <ip>
ntp server <ip> key <n:1-65535>
ntp server <ip> prefer
ntp server <ip> key <n:1-65535> prefer
ntp authenticate
ntp authentication-key <n:1-65535> md5 ^ <w>
ntp trusted-key <n:1-65535>
ntp source ^ <if>
ntp master ^ <n:1-15>
ntp access-group peer ^ <w>
ntp access-group serve-only ^ <w>
logging host <ip>
logging <ip>
logging trap ^ <w>
logging buffered ^ <line>
logging console ^ <w>
logging source-interface ^ <if>
flow record <w>
flow exporter <w>
flow monitor <w>
event manager applet <w>
netconf-yang
netconf-yang ssh port ^ <n:1-65535>
restconf
snmp-server community <w> ro
snmp-server community <w> rw
snmp-server host <ip> <line>
key chain <w>
cdp run
lldp run`).concat(cross(['ip prefix-list <w>', 'ip prefix-list <w> seq <n:1-4294967294>'], ['permit <w>', 'deny <w>'], ['', 'ge <n:1-32>', 'le <n:1-32>', 'ge <n:1-32> le <n:1-32>']),
    cross(['ip nat inside source static'], ['tcp', 'udp'], ['<ip> <n:1-65535>'], ['<ip> <n:1-65535>', 'interface <if> <n:1-65535>'], ['', 'extendable'])),
  if: S(`
description ^ <line>
shutdown
ip address ^ <ip> <ip>
switchport
switchport mode ^ access
switchport mode ^ trunk
switchport mode ^ dynamic auto
switchport mode ^ dynamic desirable
switchport access vlan ^ <n:1-4094>
switchport voice vlan ^ <n:1-4094>
switchport trunk encapsulation ^ dot1q
switchport trunk native vlan ^ <n:1-4094>
switchport trunk allowed vlan ^ <vlans>
switchport trunk allowed vlan ^ all
switchport trunk allowed vlan ^ none
switchport trunk allowed vlan add <vlans>
switchport trunk allowed vlan remove <vlans>
switchport trunk allowed vlan except <vlans>
switchport nonegotiate
channel-protocol ^ lacp
channel-protocol ^ pagp
channel-group ^ <n:1-48> mode active
channel-group ^ <n:1-48> mode passive
channel-group ^ <n:1-48> mode desirable
channel-group ^ <n:1-48> mode auto
channel-group ^ <n:1-48> mode on
spanning-tree portfast
spanning-tree portfast trunk
spanning-tree portfast edge
spanning-tree portfast edge trunk
spanning-tree portfast disable
spanning-tree bpduguard ^ enable
spanning-tree bpduguard ^ disable
spanning-tree bpdufilter ^ enable
spanning-tree guard ^ root
spanning-tree cost ^ <n:1-200000000>
spanning-tree port-priority ^ <n:0-240>
spanning-tree vlan <vlans> cost ^ <n:1-200000000>
spanning-tree vlan <vlans> port-priority ^ <n:0-240>
encapsulation dot1q ^ <n:1-4094>
ip ospf <n:1-65535> area ^ <w>
ip ospf network ^ point-to-point
ip ospf network ^ broadcast
ip ospf network ^ non-broadcast
ip ospf network ^ point-to-multipoint
ip ospf hello-interval ^ <n:1-65535>
ip ospf dead-interval ^ <n:1-65535>
ip ospf cost ^ <n:1-65535>
ip ospf priority ^ <n:0-255>
ip ospf mtu-ignore
ip ospf authentication ^ message-digest
ip ospf message-digest-key <n:1-255> md5 ^ <w>
ip mtu ^ <n:68-9216>
mtu ^ <n:64-9216>
ip tcp adjust-mss ^ <n:500-1460>
keepalive ^ <n:0-32767> <n:1-255>
bandwidth ^ <n:1-10000000>
delay ^ <n:1-16777215>
load-interval ^ <n:30-600>
duplex ^ <w>
speed ^ <w>
standby version ^ <n:1-2>
standby <n:0-4095> ip ^ <ip>
standby <n:0-4095> priority ^ <n:0-255>
standby <n:0-4095> preempt
standby <n:0-4095> preempt delay minimum ^ <n:0-3600>
standby <n:0-4095> preempt delay minimum ^ <n:0-3600> reload <n:0-3600>
standby <n:0-4095> preempt delay reload ^ <n:0-3600>
standby <n:0-4095> track <n:1-1000> decrement ^ <n:1-255>
standby <n:0-4095> track <n:1-1000>
standby <n:0-4095> authentication ^ <line>
standby <n:0-4095> timers ^ <n:1-254> <n:1-255>
vrrp <n:1-255> ip ^ <ip>
vrrp <n:1-255> priority ^ <n:1-254>
vrrp <n:1-255> preempt
vrrp <n:1-255> track <n:1-1000> decrement ^ <n:1-255>
ip nat inside
ip nat outside
ip access-group <w> in
ip access-group <w> out
ip vrf forwarding ^ <w>
vrf forwarding ^ <w>
tunnel source ^ <if>
tunnel source ^ <ip>
tunnel destination ^ <ip>
tunnel mode ^ gre ip
tunnel mode ^ ipsec ipv4
tunnel protection ipsec profile ^ <w>
ip flow monitor <w> input
ip flow monitor <w> output
service-policy input ^ <w>
service-policy output ^ <w>
ip helper-address <ip>
negotiation auto
cdp enable`),
  vlan: S(`name ^ <w>
remote-span
state ^ active
shutdown`),
  ospf: S(`
router-id ^ <ip>
network <ip> <ip> area <w>
passive-interface <if>
passive-interface default
area <w> range <ip> <ip>
area <w> range <ip> <ip> advertise
area <w> range <ip> <ip> not-advertise
area <w> range <ip> <ip> cost <n:0-16777215>
area <w> stub
area <w> stub no-summary
area <w> nssa
area <w> filter-list prefix <w> in
area <w> filter-list prefix <w> out
area <w> authentication message-digest
auto-cost reference-bandwidth ^ <n:1-4294967>
default-information originate
default-information originate always
redistribute connected
redistribute connected subnets
redistribute static
redistribute static subnets
log-adjacency-changes
maximum-paths ^ <n:1-32>`),
  eigrp: S(`
network <ip>
network <ip> <ip>
no auto-summary
variance ^ <n:1-128>
passive-interface <if>
eigrp router-id ^ <ip>`),
  bgp: S(`
bgp router-id ^ <ip>
bgp log-neighbor-changes
bgp default local-preference ^ <n:0-4294967295>
bgp always-compare-med
neighbor <ip> remote-as ^ <n:1-4294967295>
neighbor <ip> description ^ <line>
neighbor <ip> update-source ^ <if>
neighbor <ip> ebgp-multihop ^ <n:1-255>
neighbor <ip> next-hop-self
neighbor <ip> shutdown
neighbor <ip> password ^ <w>
neighbor <ip> weight ^ <n:0-65535>
neighbor <ip> route-map <w> in
neighbor <ip> route-map <w> out
neighbor <ip> activate
network <ip> mask <ip>
network <ip>
redistribute connected
redistribute static
redistribute ospf <n:1-65535>
address-family ipv4 unicast
address-family ipv4`),
  bgpaf: S(`
neighbor <ip> activate
neighbor <ip> next-hop-self
neighbor <ip> weight ^ <n:0-65535>
neighbor <ip> route-map <w> in
neighbor <ip> route-map <w> out
network <ip> mask <ip>
network <ip>
redistribute connected
redistribute static
redistribute ospf <n:1-65535>
exit-address-family`),
  line: S(`
login
login local
login authentication ^ <w>
password ^ <line>
transport input ^ ssh
transport input ^ telnet
transport input ^ telnet ssh
transport input ^ ssh telnet
transport input ^ all
transport input ^ none
transport output ^ ssh
transport output ^ telnet
transport output ^ all
transport output ^ none
exec-timeout ^ <n:0-35791> <n:0-2147483>
exec-timeout ^ <n:0-35791>
access-class <w> in
access-class <w> in vrf-also
access-class <w> out
logging synchronous
privilege level ^ <n:0-15>`),
  acl: S(`
permit <line>
deny <line>
<n:1-2147483647> permit <line>
<n:1-2147483647> deny <line>
remark <line>`),
  routemap: S(`
match ip address prefix-list ^ <w>
match ip address ^ <w>
match as-path ^ <n:1-500>
set local-preference ^ <n:0-4294967295>
set metric ^ <n:0-4294967295>
set weight ^ <n:0-65535>
set as-path prepend ^ <line>
set ip next-hop ^ <ip>
set origin ^ igp
set origin ^ incomplete
set community ^ <line>
description ^ <line>`),
  sla: S(`
icmp-echo ^ <ip>
icmp-echo ^ <ip> source-interface <if>
icmp-echo ^ <ip> source-ip <ip>
udp-jitter ^ <ip> <n:1-65535>
frequency ^ <n:1-604800>
timeout ^ <n:0-604800000>
threshold ^ <n:0-60000>`),
  track: S(`delay up ^ <n:0-180>
delay down ^ <n:0-180>
delay up ^ <n:0-180> down <n:0-180>`),
  vrf: S(`
rd ^ <w>
route-target export <w>
route-target import <w>
route-target both <w>
description ^ <line>
address-family ipv4
address-family ipv4 unicast`),
  vrfaf: S(`
route-target export <w>
route-target import <w>
route-target both <w>
exit-address-family`),
  erspan: S(`
source interface <if>
source interface <if> rx
source interface <if> tx
source interface <if> both
source vlan <vlans>
destination interface ^ <if>
filter vlan ^ <vlans>
filter ip access-group ^ <w>
shutdown
destination
source`),
  erspansub: S(`
erspan-id ^ <n:1-1023>
ip address ^ <ip>
origin ip address ^ <ip>
mtu ^ <n:64-9216>
ip ttl ^ <n:1-255>`),
  classmap: S(`
match access-group <n:1-2699>
match access-group name <w>
match ip dscp <line>
match dscp <line>
match protocol <w>
description ^ <line>`),
  policymap: S(`class <w>`),
  pclass: cross(['police ^'], ['<n:8000-10000000000>', '<n:8000-10000000000> <n:1000-512000000>', '<n:8000-10000000000> <n:1000-512000000> <n:1000-512000000>', 'cir <n:8000-10000000000>', 'cir <n:8000-10000000000> bc <n:1000-512000000>', 'cir <n:8000-10000000000> bc <n:1000-512000000> be <n:1000-512000000>', 'rate <n:1-10000000> pps'],
    ['', ...cross(['conform-action'], ['transmit', 'drop'], ['', ...cross(['exceed-action'], ['transmit', 'drop'], ['', 'violate-action transmit', 'violate-action drop'])])]).concat(S(`
set dscp ^ <w>
set ip dscp ^ <w>
priority ^ <n:8-10000000>
priority ^ percent <n:1-100>
bandwidth ^ <n:8-10000000>
bandwidth ^ percent <n:1-100>
shape average ^ <n:8000-10000000000>
fair-queue
class <w>`)),
  police: cross(['conform-action ^', 'exceed-action ^', 'violate-action ^'], ['transmit', 'drop']),
  cp: S(`service-policy input ^ <w>
service-policy output ^ <w>`),
  frecord: S(`
match ipv4 source address
match ipv4 destination address
match ipv4 protocol
match ipv4 tos
match transport source-port
match transport destination-port
match interface input
match application name
collect counter bytes
collect counter bytes long
collect counter packets
collect counter packets long
collect interface output
collect timestamp sys-uptime first
collect timestamp sys-uptime last
description ^ <line>`),
  fexporter: S(`
destination ^ <ip>
source ^ <if>
transport udp ^ <n:1-65535>
export-protocol ^ netflow-v9
export-protocol ^ ipfix
template data timeout ^ <n:1-86400>
option interface-table
description ^ <line>`),
  fmonitor: S(`
record ^ <w>
record ^ netflow ipv4 original-input
exporter <w>
cache timeout active ^ <n:1-604800>
cache timeout inactive ^ <n:1-604800>
description ^ <line>`),
  eem: S(`
event none
event syslog pattern <line>
event timer cron cron-entry <line>
event timer cron name <w> cron-entry <line>
event timer countdown time <n:1-4294967295>
event timer watchdog time <n:1-4294967295>
event track <n:1-1000> state <w>
event snmp oid <line>
action <w> ^ cli command <line>
action <w> ^ syslog msg <line>
action <w> ^ syslog priority <w> msg <line>
action <w> ^ puts <line>
action <w> ^ wait <n:1-31536000>
description ^ <line>`),
  radius: S(`address ipv4 <ip> auth-port <n:1-65535> acct-port <n:1-65535>
address ipv4 <ip>
key ^ <line>`),
  radgroup: S(`server name <w>`),
  keychain: S(`key <n:0-2147483647>
key-string ^ <line>`),
};
export const MODE = { config: 'config', if: 'config-if', vlan: 'config-vlan', ospf: 'config-router', eigrp: 'config-router', bgp: 'config-router', bgpaf: 'config-router-af', line: 'config-line', acl: 'config-ext-nacl', routemap: 'config-route-map', sla: 'config-ip-sla', track: 'config-track', vrf: 'config-vrf', vrfaf: 'config-vrf-af', erspan: 'config-mon-erspan-src', erspansub: 'config-mon-erspan-src-dst', classmap: 'config-cmap', policymap: 'config-pmap', pclass: 'config-pmap-c', police: 'config-pmap-c-police', cp: 'config-cp', frecord: 'config-flow-record', fexporter: 'config-flow-exporter', fmonitor: 'config-flow-monitor', eem: 'config-applet', radius: 'config-radius-server', radgroup: 'config-sg-radius', keychain: 'config-keychain' };
export const ENTER = [[/^interface /, 'if'], [/^vlan /, 'vlan'], [/^router ospf /, 'ospf'], [/^router eigrp /, 'eigrp'], [/^router bgp /, 'bgp'], [/^line /, 'line'], [/^ip access-list (standard|extended) /, 'acl'], [/^route-map /, 'routemap'], [/^ip sla \d+$/, 'sla'], [/^track \d+( |$)/, 'track'], [/^(vrf definition|ip vrf) /, 'vrf'], [/^monitor session \d+ type /, 'erspan'], [/^class-map /, 'classmap'], [/^policy-map /, 'policymap'], [/^control-plane$/, 'cp'], [/^flow record /, 'frecord'], [/^flow exporter /, 'fexporter'], [/^flow monitor /, 'fmonitor'], [/^event manager applet /, 'eem'], [/^radius server /, 'radius'], [/^aaa group server radius /, 'radgroup'], [/^key chain /, 'keychain']];
const IFS = `show running-config
show running-config interface <if>
show startup-config
show version
show clock
show logging
show ip interface brief
show interfaces
show interfaces <if>
show interfaces <if> switchport
show interfaces switchport
show ip interface
show ip interface <if>
show mac address-table
show mac address-table interface <if>
show mac address-table vlan <n:1-4094>
show interfaces status
show interfaces status err-disabled
show interfaces trunk
show interfaces <if> trunk
show interfaces description
show vlan
show vlan brief
show vlan id <n:1-4094>
show vtp status
show cdp neighbors
show etherchannel summary
show lacp neighbor
show spanning-tree
show spanning-tree vlan <n:1-4094>
show spanning-tree root
show spanning-tree interface <if>
show spanning-tree summary
show errdisable recovery
show standby
show standby brief
show vrrp
show vrrp brief
show ip route
show ip route <ip>
show ip route ospf
show ip route bgp
show ip route static
show ip route connected
show ip route vrf <w>
show ip route vrf <w> <ip>
show ip vrf
show vrf
show ip protocols
show ip ospf
show ip ospf neighbor
show ip ospf interface
show ip ospf interface brief
show ip ospf interface <if>
show ip ospf database
show ip bgp
show ip bgp <ip>
show ip bgp summary
show bgp ipv4 unicast
show bgp ipv4 unicast summary
show ip bgp neighbors
show ip bgp neighbors <ip>
show ip bgp neighbors <ip> advertised-routes
show ip bgp neighbors <ip> routes
show ip nat translations
show ip nat statistics
show access-lists
show access-lists <w>
show ip access-lists
show ip access-lists <w>
show arp
show ip arp
show ip arp vrf <w>
show ip ssh
show users
show privilege
show aaa servers
show monitor session <n:1-66>
show monitor session all
show monitor
show policy-map
show policy-map control-plane
show class-map
show ntp status
show ntp associations
show ip sla configuration
show ip sla summary
show ip sla statistics
show ip sla statistics <n:1-2147483647>
show ip sla configuration <n:1-2147483647>
show track
show track <n:1-1000>
show track brief
show flow record
show flow exporter
show flow monitor
show flow monitor <w>
show flow monitor <w> cache
show flow monitor name <w> cache
show flow interface
show event manager policy registered
show netconf-yang status
show platform software yang-management process
show route-map
show ip prefix-list
show crypto key mypubkey rsa
show ip http server status`;
G.exec = S(`enable
configure terminal
disable
exit
logout
write memory
write
copy running-config startup-config
terminal monitor
terminal length <n:0-512>
clear ip nat translation *
clear ip ospf process
clear ip ospf <n:1-65535> process
clear logging
clear counters
clear ip route *
ping <ip>
ping <ip> source <if>
ping <ip> source <ip>
ping <ip> repeat <n:1-2147483647>
ping <ip> repeat <n:1-2147483647> source <if>
ping <ip> source <if> repeat <n:1-2147483647>
ping vrf <w> <ip>
ping vrf <w> <ip> source <if>
ping <ip> size <n:36-18024> df-bit
traceroute <ip>
traceroute <ip> source <if>
telnet <ip>
ssh -l <w> <ip>
event manager run <w>
undebug all
${IFS}`).concat(cross(['clear ip bgp', 'clear bgp ipv4 unicast'], ['*', '<ip>'], ['', 'in', 'out', 'soft', 'soft in', 'soft out']));

const COMP = {}; const comp = p => COMP[p] ||= { raw: p, key: (() => { const t = p.split(' '), i = t.indexOf('^'); return i < 0 ? -1 : i; })(), t: p.split(' ').filter(x => x !== '^') };
function param(t, words, i) { // returns [value, consumed] or null
  const w = words[i];
  if (t === '<ip>') return isIp(w) ? [w, 1] : null;
  if (t === '<w>') return [w, 1];
  if (t === '<line>') return [words.slice(i).join(' '), words.length - i];
  if (t === '<vlans>') return /^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(w) && w.split(',').every(p => { const [a, b = a] = p.split('-').map(Number); return a >= 1 && a <= b && b <= 4094; }) ? [w, 1] : null;
  if (t === '<if>') { let l = ifLong(w); if (l) return [l, 1]; if (words[i + 1] && /^[a-z-]+$/i.test(w) && (l = ifLong(w + words[i + 1]))) return [l, 2]; return null; }
  const m = t.match(/^<n:(\d+)-(\d+)>$/); if (m) return /^\d+$/.test(w) && +w >= +m[1] && +w <= +m[2] ? [String(+w), 1] : null;
  return null;
}
const PN = { '<ip>': 'A.B.C.D', '<w>': 'WORD', '<line>': 'LINE', '<vlans>': '<1-4094>', '<if>': 'INTERFACE' };
const lab = t => PN[t] || (t.startsWith('<n:') ? '<' + t.slice(3) : t);
// Match words against a mode's patterns. partial=true lets the command stop early (used by "no", "?" and Tab).
export function match(mode, words, partial = false) {
  let cand = G[mode].map(p => ({ c: comp(p), ti: 0, out: [] })), i = 0;
  while (i < words.length) {
    const w = words[i].toLowerCase(); const live = cand.filter(x => x.ti < x.c.t.length);
    let lits = [...new Set(live.map(x => x.c.t[x.ti]).filter(t => t[0] !== '<' && t.toLowerCase().startsWith(w)))];
    if (lits.includes(w)) lits = [w];
    if (lits.length > 1) { // several keywords: ambiguous unless they are the same word
      return { err: 'ambiguous', at: i };
    }
    let next = [], used = 1;
    if (lits.length) next = live.filter(x => x.c.t[x.ti] === lits[0]).map(x => ({ ...x, ti: x.ti + 1, out: [...x.out, lits[0]] }));
    else {
      const hits = live.map(x => [x, x.c.t[x.ti][0] === '<' ? param(x.c.t[x.ti], words, i) : null]).filter(h => h[1]);
      if (hits.length) { const strict = hits.filter(h => !['<w>', '<line>'].includes(h[0].c.t[h[0].ti])); const h2 = strict.length ? strict : hits; used = Math.max(...h2.map(h => h[1][1])); next = h2.filter(h => h[1][1] === used).map(([x, v]) => ({ ...x, ti: x.ti + 1, out: [...x.out, v[0]] })); }
    }
    if (!next.length) return { err: 'invalid', at: i };
    cand = next; i += used;
  }
  const full = cand.find(x => x.ti === x.c.t.length);
  if (full) return { ok: true, line: full.out.join(' '), key: full.c.key < 0 ? null : full.out.slice(0, full.c.key).join(' '), pat: full.c.raw, next: cand };
  return partial ? { ok: true, line: cand[0].out.join(' '), partial: true, next: cand } : { err: 'incomplete', next: cand };
}
export function options(mode, words) { // completions for the token after `words`
  if (!words.length) return [...new Set(G[mode].map(p => lab(comp(p).t[0])))].sort();
  const m = match(mode, words, true); if (!m.ok) return m.err === 'ambiguous' ? null : [];
  const o = [...new Set(m.next.filter(x => x.ti < x.c.t.length).map(x => lab(x.c.t[x.ti])))].sort(); if (m.next.some(x => x.ti === x.c.t.length)) o.push('<cr>'); return o;
}
