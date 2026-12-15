// Local display snapshots, independent of the desk and the live feed.
export const groups = [
  { name: 'Trò chơi cục bộ', tables: [
    'xoc-dia-c151', 'xoc-dia-152', 'extra-tai-xiu-c132', 'extra-tai-xiu-132',
  ] },
  { name: 'Truyền Thống', tables: [
    'baccarat-c06', 'baccarat-c07', 'baccarat-c08', 'baccarat-c09', 'baccarat-c10',
    'baccarat-c14', 'baccarat-c04', 'baccarat-c20', 'baccarat-c21', 'baccarat-c01',
    'baccarat-c02', 'baccarat-c03', 'baccarat-c12', 'baccarat-c13', 'baccarat-c17',
    'baccarat-c18', 'baccarat-c19', 'baccarat-c22', 'baccarat-c05', 'baccarat-7',
    'baccarat-8', 'baccarat-9', 'baccarat-10', 'baccarat-11', 'baccarat-12',
    'baccarat-13', 'baccarat-14', 'baccarat-15', 'baccarat-c11',
  ] },
  { name: 'Xóc Đĩa', tables: [
    'xoc-dia-c151', 'xoc-dia-152',
  ] },
  { name: 'Xí ngầu', tables: [
    'extra-tai-xiu-c132', 'extra-tai-xiu-132',
  ] },
  { name: 'Rồng Hổ', tables: [
    'rong-ho-33',
  ] },
  { name: 'Roulette', tables: [
    'roulette-71', 'roulette-tu-dong-72',
  ] },
]

export const tables = {
  'baccarat-c04': {
    name: 'Baccarat C04', dealer: 'Baby', portrait: 'dealer-baby.png', badge: 'badge-2.png',
    status: 'Mở bài', stats: [['B', '17'], ['P', '24'], ['T', '6']], players: '6,415', amount: '2,886,798',
    rows: ['RpbURUbUbU', 'RU.URU', '.U..R', '....R', '....R..BBB', ''], tag: 'Cầu đơn',
  },
  'baccarat-c06': {
    name: 'Baccarat C06', dealer: 'Maomi', portrait: 'dealer-maomi.png', badge: 'badge-2.png',
    status: 'Mở bài', stats: [['B', '25'], ['P', '11'], ['T', '3']], players: '5,578', amount: '1,961,270',
    rows: ['bURURPBXBP', 'RUpUR.B.B', 'R...R.B.b', '....R...B', '....R...B', '....R...B'], tag: 'Cầu đinh Con',
  },
  'baccarat-c07': {
    name: 'Baccarat C07', dealer: 'Cara', portrait: 'dealer-cara.png', badge: 'badge-2.png',
    status: 'Mở bài', stats: [['B', '22'], ['P', '21'], ['T', '5']], players: '2,937', amount: '751,607',
    rows: ['bDRURURURP', '.DR......P', '.UR......P', '..H......P', '', ''], tag: '4 Bệt Con',
  },
  'baccarat-c08': {
    name: 'Baccarat C08', dealer: 'Sammy', portrait: 'dealer-sammy.png', badge: 'badge-2.png',
    status: '8', stats: [['B', '24'], ['P', '29'], ['T', '7']], players: '1,664', amount: '86,804',
    rows: ['U2URXRDURU', '.RU.p....R', '..p', '', '', ''],
  },
  'baccarat-c09': {
    name: 'Baccarat C09', dealer: 'Buni', portrait: 'dealer-buni.png', badge: 'badge-2.png',
    status: '', stats: [['B', '0'], ['P', '0'], ['T', '0']], players: '510', amount: '0',
    rows: [],
  },
  'baccarat-c10': {
    name: 'Baccarat C10', dealer: 'Ran', portrait: 'dealer-ran.png', badge: 'badge-2.png',
    status: '3', stats: [['B', '14'], ['P', '7'], ['T', '4']], players: '1,705', amount: '397,876',
    rows: ['URpbURpRpR', 'U......RUR', '.......R', '.......R', '.......RRB', ''], tag: 'Cầu 232',
  },
  'baccarat-c20': {
    name: 'Baccarat C20', dealer: 'Mimi', portrait: 'dealer-mimi.png', badge: 'badge-2.png',
    status: 'Mở bài', stats: [['B', '26'], ['P', '28'], ['T', '7']], players: '1,090', amount: '461,462',
    rows: ['URpRURURUb', 'B.Ub.RpR', 'B.U...UR', 'B.....UR', 'B...BBU', 'B...R'], tag: 'Cầu nghiêng Cái',
  },
  'baccarat-c21': {
    name: 'Baccarat C21', dealer: 'Moon', portrait: 'dealer-moon.png', badge: 'badge-2.png',
    status: 'Mở bài', stats: [['B', '32'], ['P', '16'], ['T', '2']], players: '1,210', amount: '266,044',
    rows: ['URURURURUR', 'BRUR.....R', 'BRUR.....R', '.R.RRR', '.b...BR', '.RRBR'], tag: 'Cầu đinh Con',
  },
  'baccarat-c01': {
    name: 'Baccarat C01', dealer: 'Lay', portrait: 'dealer-lay.png', badge: 'badge-11.png',
    status: '', stats: [['B', '0'], ['P', '0'], ['T', '0']], players: '1,709', amount: '0',
    rows: [],
  },
  'baccarat-c02': {
    name: 'Baccarat C02', dealer: 'Tangmo', portrait: 'dealer-tangmo.png', badge: 'badge-11.png',
    status: '9', stats: [['B', '27'], ['P', '14'], ['T', '2']], players: '3,468', amount: '70,521',
    rows: ['RURURURURU.B', 'RUR......U.B', 'R.R........B', 'R', 'R.....RB', 'R'], tag: 'Cầu đinh Cái',
  },
  'baccarat-c03': {
    name: 'Baccarat C03', dealer: 'Lana', portrait: 'dealer-lana.png', badge: 'badge-11.png',
    status: 'Mở bài', stats: [['B', '25'], ['P', '18'], ['T', '4']], players: '2,678', amount: '1,296,072',
    rows: ['URURURURUR', 'U...UR.R', 'U...U', 'U', 'B...BBB', 'B...R'], tag: 'Cầu nghiêng Cái',
  },
  'baccarat-c12': {
    name: 'Baccarat C12', dealer: 'Haru', portrait: 'dealer-haru.png', badge: 'badge-15.png',
    status: 'Mở bài', stats: [['B', '18'], ['P', '18'], ['T', '1']], players: '683', amount: '171,018',
    rows: ['URURURURUR', '.RU...p', '..U...U', '......U', '......RB', ''], tag: 'Cầu đinh Cái',
  },
  'baccarat-c13': {
    name: 'Baccarat C13', dealer: 'Pepsi', portrait: 'dealer-pepsi.png', badge: 'badge-15.png',
    status: 'Mở bài', stats: [['B', '16'], ['P', '12'], ['T', '5']], players: '954', amount: '216,474',
    rows: ['RURURURpbU', 'R.RURUbUR', 'R.....R.b', 'R.......R', 'R...BB', '...BR'], tag: 'Cầu nghiêng Con',
  },
  'baccarat-c17': {
    name: 'Baccarat C17', dealer: 'Honeypie', portrait: 'dealer-honeypie.png', badge: null,
    status: 'Mở bài', stats: [['B', '19'], ['P', '17'], ['T', '6']], players: '535', amount: '188,841',
    rows: ['pbpRpRURUR', '.Rp.U..R.R', '....U....R', '', '', ''],
  },
  'baccarat-c18': {
    name: 'Baccarat C18', dealer: 'Cove', portrait: 'dealer-cove.png', badge: null,
    status: '3', stats: [['B', '2'], ['P', '3'], ['T', '2']], players: '391', amount: '81,120',
    rows: ['RUbU', 'BU', 'B', 'B', '', ''],
  },
  'baccarat-c19': {
    name: 'Baccarat C19', dealer: 'Stellababy', portrait: 'dealer-stellababy.png', badge: null,
    status: 'Mở bài', stats: [['B', '29'], ['P', '24'], ['T', '7']], players: '692', amount: '368,287',
    rows: ['RURUbURURp', '..R..URURU', '..R...bUR', '......RUR', '.......URB', ''], tag: 'Cầu 232',
  },
  'baccarat-c22': {
    name: 'Baccarat C22', dealer: 'Leslie', portrait: 'dealer-leslie.png', badge: null,
    status: 'Mở bài', stats: [['B', '3'], ['P', '3'], ['T', '0']], players: '210', amount: '66,337',
    rows: ['URUR', '.RU', '', '', '', ''],
  },
  'baccarat-c05': {
    name: 'Baccarat C05', dealer: 'Jewel', portrait: 'dealer-jewel.png', badge: 'badge-22.png',
    status: 'Mở bài', stats: [['B', '1'], ['P', '4'], ['T', '0']], players: '233', amount: '0',
    rows: ['URU', '..U', '..U', '', '', ''],
  },
  'baccarat-7': {
    name: 'Baccarat 7', dealer: 'KIKI', portrait: 'dealer-kiki.png', badge: null,
    status: 'Mở bài', stats: [['B', '20'], ['P', '16'], ['T', '7']], players: '756', amount: '1,409,321',
    rows: ['UbUbpRUbUR', 'UR......pR', 'pR', '', '', ''],
  },
  'baccarat-8': {
    name: 'Baccarat 8', dealer: 'Naian', portrait: 'dealer-naian.png', badge: null,
    status: '15', stats: [['B', '11'], ['P', '11'], ['T', '2']], players: '429', amount: '0',
    rows: ['URURURURUR', 'U.pR.R..UR', 'P.UB.....B', '', '', ''],
  },
  'baccarat-9': {
    name: 'Baccarat 9', dealer: 'Quinn', portrait: 'dealer-quinn.png', badge: null,
    status: 'Mở bài', stats: [['B', '10'], ['P', '15'], ['T', '1']], players: '437', amount: '154,137',
    rows: ['URURURURUR', 'URp...U.UR', 'URU.....U', '.RU.....U', '........U', ''],
  },
  'baccarat-10': {
    name: 'Baccarat 10', dealer: 'Joss', portrait: 'dealer-joss.png', badge: null,
    status: '4', stats: [['B', '11'], ['P', '11'], ['T', '1']], players: '279', amount: '25,582',
    rows: ['RURpRpRURU', '.pR..UR.R', '......R....B', '...........B', '...........B', '...........B'],
  },
  'baccarat-11': {
    name: 'Baccarat 11', dealer: 'FARAH', portrait: 'dealer-farah.png', badge: null,
    status: 'Mở bài', stats: [['B', '23'], ['P', '20'], ['T', '2']], players: '280', amount: '27,576',
    rows: ['URURURURUb', 'URU.U.URU', 'UR.....R', 'U......R', 'U', ''],
  },
  'baccarat-12': {
    name: 'Baccarat 12', dealer: 'Sol', portrait: 'dealer-sol.png', badge: null,
    status: 'Mở bài', stats: [['B', '15'], ['P', '9'], ['T', '1']], players: '238', amount: '52,233',
    rows: ['pRURURURUR', 'URUR..UR.R', 'pR.....R', '.R.....R', '.R.....R', ''],
  },
  'baccarat-13': {
    name: 'Baccarat 13', dealer: 'Maria', portrait: 'dealer-maria.png', badge: null,
    status: 'Mở bài', stats: [['B', '13'], ['P', '15'], ['T', '3']], players: '266', amount: '131,267',
    rows: ['RURURURpbU', 'R..U.U..RU', '...U.....U', '.........p', '.......BB', ''], tag: '4 Bệt Con',
  },
  'baccarat-14': {
    name: 'Baccarat 14', dealer: 'Jenna', portrait: 'dealer-jenna.png', badge: null,
    status: 'Mở bài', stats: [['B', '23'], ['P', '21'], ['T', '3']], players: '376', amount: '114,125',
    rows: ['URURURURUb', 'U...URURU', '......URU', '', '....BB', '....R'], tag: 'Cầu nghiêng Cái',
  },
  'baccarat-15': {
    name: 'Baccarat 15', dealer: 'Shirley', portrait: 'dealer-shirley.png', badge: null,
    status: 'Mở bài', stats: [['B', '15'], ['P', '16'], ['T', '4']], players: '189', amount: '40,865',
    rows: ['pRURpRPRUR', 'URp.....UR', 'UR.......R', 'UR', '', ''],
  },
  'baccarat-c14': {
    name: 'Baccarat C14', dealer: 'Uri', portrait: 'dealer-uri.png', badge: 'badge-2.png',
    status: 'Mở bài', stats: [['B', '1'], ['P', '1'], ['T', '0']], players: '488', amount: '125,851',
    rows: ['UR', '', '', '', '', ''],
  },
  'baccarat-c11': {
    name: 'Baccarat C11', dealer: 'Jjackgui', portrait: 'dealer-jjackgui.png', badge: 'badge-15.png',
    status: 'Mở bài', stats: [['B', '0'], ['P', '1'], ['T', '0']], players: '247', amount: '43,260',
    rows: ['U', '', '', '', '', ''],
  },
  'xoc-dia-c151': {
    name: 'Xóc Đĩa C151', dealer: 'Dolla', portrait: 'dealer-dolla.png', badge: 'badge-2.png',
    status: 'Đang lắc', stats: [['E', '55'], ['O', '45']], players: '1,388', amount: '280,220',
    road: 'road-xoc-dia-c151.png',
  },
  'xoc-dia-152': {
    name: 'Xóc Đĩa 152', dealer: 'Maddie', portrait: 'dealer-maddie.png', badge: null,
    status: '4', stats: [['E', '38'], ['O', '62']], players: '539', amount: '83,097',
    road: 'road-xoc-dia-152.png',
  },
  'extra-tai-xiu-c132': {
    name: 'Extra Tài xỉu C132', dealer: 'Sachi', portrait: 'dealer-sachi.png', badge: 'badge-2.png',
    status: 'Đang lắc', stats: [['B', '51'], ['S', '48'], ['T', '1']], players: '1,622', amount: '401,058',
    road: 'road-extra-tai-xiu-c132.png',
  },
  'extra-tai-xiu-132': {
    name: 'Extra Tài xỉu 132', dealer: 'Cary', portrait: 'dealer-cary.png', badge: null,
    status: 'Đang lắc', stats: [['B', '44'], ['S', '52'], ['T', '4']], players: '911', amount: '0',
    road: 'road-extra-tai-xiu-132.png',
  },
  'rong-ho-33': {
    name: 'Rồng Hổ 33', dealer: 'Kimm', portrait: 'dealer-kimm.png', badge: null,
    status: 'Mở bài', stats: [['D', '2'], ['T', '1'], ['T', '0']], players: '613', amount: '40,775',
    rows: ['UR', '.R', '', '', '', ''],
  },
  'roulette-71': {
    name: 'Roulette 71', dealer: 'Neli', portrait: 'dealer-neli.png', badge: null,
    status: 'Đang xoay hạt', stats: [['', '51'], ['', '46'], ['0', '3']], players: '521', amount: '216,837',
    road: 'road-roulette-71.png',
  },
  'roulette-tu-dong-72': {
    name: 'Roulette Tự Động 72', dealer: 'AutoRou', portrait: 'dealer-autorou.png', badge: null,
    status: 'Đang xoay hạt', stats: [['', '49'], ['', '45'], ['0', '6']], players: '184', amount: '51,059',
    road: 'road-roulette-tu-dong-72.png',
  },
}
