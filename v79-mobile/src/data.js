export const categories = [
  { id: 'hot', name: 'Hot Nhất' },
  { id: 'live', name: 'Casino', rows: 9 },
  { id: 'slot', name: 'Nổ Hũ' },
  { id: 'fish', name: 'Bắn Cá' },
  { id: 'pvp', name: 'Game Bài' },
  { id: 'sport', name: 'Thể Thao', rows: 5 },
  { id: 'cockfight', name: 'Đá Gà', rows: 4 },
  { id: 'esport', name: 'Esports', rows: 3 },
  { id: 'lottery', name: 'Xổ Số', rows: 2 },
]

export const shortcuts = [
  ['live', 'TRỰC TIẾP'],
  ['guide', 'HƯỚNG DẪN'],
  ['agent', 'ĐẠI LÝ'],
  ['share', 'GIỚI THIỆU'],
  ['service', 'HỖ TRỢ'],
]

export const memberShortcuts = [
  ['live', 'TRỰC TIẾP'],
  ['deposit', 'NẠP'],
  ['withdraw', 'RÚT'],
  ['agent', 'ĐẠI LÝ'],
  ['share', 'GIỚI THIỆU'],
]

export const demoProfile = { name: 'V79 Mẫu', balance: '10,000.00', unread: 2 }
export const demoBanks = ['MB BANK', 'TPBANK', 'VIETIN BANK']

export const withdrawalMethods = [
  { name: 'Thẻ ngân hàng', title: 'Thẻ ngân hàng của tôi', limit: demoBanks.length, min: 100, max: 100000, icon: 'bank' },
  { name: 'Ví ảo', title: 'Ví của tôi', limit: 2, min: 1000, max: 100000, icon: 'coin', empty: 'Chưa có ví ảo' },
  { name: 'Ví điện tử', title: 'Ví điện tử của tôi', limit: 1, min: 100, max: 50000, icon: 'wallet', empty: 'Chưa có ví điện tử' },
]

export const banners = [
  '7 ngày vàng – Nạp là tặng ngay 6%',
  'V79 cảnh báo cẩn trọng kênh giả mạo',
  'Live cực cháy – Code cực khủng cùng V79',
  'Đăng ký tài khoản tặng 58K',
  'Casino Sexy đại chiến đua top – Săn thưởng khủng',
  'Lưu link chính thức V79 bảo mật nhanh chóng 24/7',
  'Like & Share Facebook – Rinh quà thả ga',
]

export const promotions = ['1.jpg', '2.png', '3.jpg', '4.jpg', '5.png', '6.png', '7.jpg']

export const announcement = 'Mở Cẩm nang để xem hướng dẫn sử dụng tài khoản và lịch sử giao dịch. Điểm trong ví chỉ dùng để trải nghiệm, không thể đổi thành tiền thật.'

export const helpTopics = [
  { title: 'Giới thiệu về V79', text: 'Chọn danh mục trên trang chủ để xem trò chơi. Trong Casino Sexy, chọn một bàn Baccarat để xem kết quả và chơi bằng chip mô phỏng.' },
  { title: 'Câu hỏi thường gặp', text: 'Trong danh mục trò chơi, nhấn biểu tượng trái tim để thêm vào Yêu thích. Mở Gần đây để tìm lại các trò chơi đã xem trên trình duyệt này.' },
  { title: 'Quy định rút tiền', text: 'Khi bạn xác nhận, hệ thống trừ điểm trong ví mô phỏng và tạo một mục trong lịch sử. Không có tiền được chuyển đến ngân hàng hoặc ví điện tử.' },
  { title: 'Quy định khuyến mãi', text: 'Bạn có thể xem các chương trình trong mục Khuyến mãi. Tài khoản mẫu không nhận thưởng hoặc đổi quà.' },
  { title: 'Chơi có trách nhiệm', text: 'Chỉ dành cho người từ 18 tuổi. Hãy đặt giới hạn thời gian, nghỉ thường xuyên và dừng chơi khi thấy khó kiểm soát.' },
  { title: 'Hướng dẫn bắt đầu', text: 'Chọn Đăng nhập, sau đó chọn Vào bằng tài khoản mẫu. Bạn có thể xem số dư và mở Cẩm nang trong mục Tài khoản.' },
]

// The home thumbnails already contain the localized titles.
export const popular = [
  'SEX055', 'DG0013', 'SB0001', 'PG0113', 'PG0046', 'JL0033',
  'SV3002', 'SPB002', 'JL0005', 'PG0055', 'PG0143', 'PG0066',
  'JL0044', 'JL0232', 'FC0004', 'FC0044', 'FC0035', 'JL0125',
  'BGA163', 'JL0007', 'JDB131', 'JDB167', 'JDB153', 'PG0148',
  'FC0027', 'FC0032', 'PG0073', 'JL0021', 'PP0349', 'PG0098',
  'JL0038', 'JDB082', 'JL0136', 'FC0038', 'PG0120', '198105',
  'TP0015', 'PG0084', 'TP0011', 'JL0156', 'PG0083', 'JDB069',
  'JL0009', 'FC0056', 'CQ0194', 'JDB083', 'VA0047', 'TP0180',
  'TP0194', 'JL0162', 'JL0221', 'OCT040', 'JL0094', 'MW0058', '197359',
]

export const providers = {
  slot: ['PG', 'JL', 'FC', 'A3', 'VGS', '168', 'SPB', 'JDB', 'TP', 'VA'],
  fish: ['JL', 'FC', 'TP', 'JDB', 'CQ9', 'FTG', 'SWG', 'KA', 'FS', 'SG'],
  pvp: ['LCC', 'KM', 'CF', '365', 'KP'],
}

export const providerNames = { LCC: 'V8', A3: 'A3 Gaming', VGS: 'VG', 168: '168Game' }

export const games = {
  slot: [
    ['PG0113.avif', 'Quyết Chiến Tiền Thưởng'],
    ['PG0055.avif', 'Đường Mạt Chược 2'],
    ['PG0066.avif', 'Kho Báu Aztec'],
    ['FC0059.png', 'Tết Nguyên Đán Moreways'],
    ['JL0033.avif', 'Siêu Át'],
    ['SPB002.avif', 'Phi Công'],
    ['JL0044.avif', 'Đế Quốc Hoàng Kim'],
    ['PG0046.avif', 'Đường Mạt Chược 1'],
    ['PG0073.avif', 'Mèo May Mắn'],
    ['807.webp', 'Vận May Garuda 1000', 'JL'],
    ['JL0156.avif', 'Ngọc May Mắn 3'],
    ['JL0162.avif', 'Siêu Ace Deluxe'],
    ['vg_3004.avif', 'Tiếng gọi danh dự', 'VGS'],
    ['JDB131.avif', 'Bát Kho Báu X-Huge'],
    ['FC0060.png', 'Chiến thắng Poker'],
  ],
  fish: [
    ['JL0005.avif', 'Jackpot Đánh Cá'],
    ['FC0027.avif', 'Thợ săn ngôi sao'],
    ['736.avif', 'Câu Cá Hũ Vàng Tốc Độ 2', 'JL'],
    ['JL0183.png', 'Jackpot Vua Tài Lộc'],
    ['JL0136.avif', 'Jackpot Vua Đại Dương'],
    ['JL0007.avif', 'Bắn Cá Vương Giả'],
    ['JDB082.avif', 'Bắn Cá Thần Tài'],
    ['JL0009.avif', 'Đánh Cá Vui Vẻ'],
    ['JL0004.webp', 'Nhà Tư Bản Khủng Long'],
    ['JDB083.avif', 'Bắn Cá Ngũ Long'],
    ['667.avif', 'Giải Đặc Biệt Rạp Xiếc', 'JL'],
    ['FC0053.avif', 'Câu Cá May Mắn Của Chư Thần'],
    ['FTG002.webp', 'Ocean Palace Loot'],
    ['JL0008.avif', 'Đoạt Bảo Truyền Kỳ'],
    ['TP0194.webp', 'Tam Tiên Bắn Cá'],
  ],
  pvp: [
    ['LCC038.avif', 'Tài Xỉu'], ['LCC035.avif', 'Xóc Đĩa'],
    ['KM0009.avif', 'Tài Xỉu'], ['KM0008.avif', 'Sic Bo'],
    ['LCC008.avif', 'Xì dách'], ['KM0007.avif', 'Bầu Cua'],
    ['KM0013.avif', 'Xóc đĩa 2'], ['KM0025.avif', 'Baccarat'],
    ['LCC046.avif', 'Tài Xỉu mini'], ['LCC043.avif', 'Tá Lả Phỏm'],
    ['LCC014.avif', 'Baccarat'], ['LCC006.avif', 'Bài Cào'],
    ['CF0015.png', 'Xóc đĩa'], ['LCC037.avif', 'Tiến Lên'],
    ['CF0021.png', 'Tiến Lên'], ['LCC002.avif', 'Xì Tố'],
    ['LCC011.avif', 'Mậu Binh'], ['CF0022.png', 'Tài Xỉu Cân Bảng'],
  ],
}

export const titleById = new Map([
  ...Object.values(games).flat().map(([file, name]) => [file.split('.')[0], name]),
  ['SEX055', 'Casino Sexy'], ['DG0013', 'Casino DG'], ['SB0001', 'Saba Thể Thao'],
  ['SV3002', 'Đá Gà THOMO'], ['PG0143', 'Khỉ Hoang Dã'],
])
