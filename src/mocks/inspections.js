// 展示資料；風險為固定樣本值，不代表正式判定規則。
export const platforms = ['Booking.com', 'Airbnb', 'Agoda', 'Instagram']
export const locations = [
  { name: '臺北市', districts: ['中山區', '大安區'] },
  { name: '宜蘭縣', districts: ['頭城鎮', '礁溪鄉'] },
  { name: '臺中市', districts: ['和平區', '西區'] },
  { name: '南投縣', districts: ['鹿谷鄉', '魚池鄉'] },
  { name: '高雄市', districts: ['鹽埕區', '鼓山區'] },
]
const photos = ['photo-1566073771259-6a8506099945', 'photo-1571896349842-33c89424de2d', 'photo-1449158743715-0a90ebb6d2d8', 'photo-1449844908441-8829872d2607', 'photo-1582719478250-c89cae4dc85b']
const names = ['OO精品旅宿', '海灣民宿', '山景小屋', '森林小棧', '日光旅宿', '濱海小屋', '池畔假期', '紅屋民宿', '南風旅居', '田野時光', '城市驛站', '山嵐小築', '漫步旅宿', '晴天小院', '綠光民宿', '海風旅店', '星空小屋', '日和旅居', '湖畔山居', '悠然小棧', '晨曦旅宿', '青山民宿', '木屋假期', '暖陽旅店']
export const listings = names.map((name, index) => {
  const city = locations[index % locations.length]
  const district = city.districts[Math.floor(index / locations.length) % 2]
  return {
    id: `listing-${index + 1}`, name, platform: platforms[index % platforms.length],
    city: city.name, district, address: `${city.name}${district}中正路 ${12 + index * 7} 號`,
    phone: `09${String(12000000 + index).padStart(8, '0')}`,
    roomTypes: index % 4 === 3 ? [] : ['雙人房', '四人房'],
    price: index % 4 === 3 ? null : "NT$2,800～6,800",
    // 尚無真實房源來源連結；不以平台首頁冒充原始房源網址。
    sourceUrl: null,
    images: index === 23 ? [] : [0, 1, 2, 3].map(offset => `https://images.unsplash.com/${photos[(index + offset) % photos.length]}?auto=format&fit=crop&w=800&q=80`),
    risk: ['high', 'medium', 'medium', 'low', 'high'][index % 5],
    inspectedAt: `2024-05-${String(31 - index).padStart(2, '0')}T${String(10 + index % 9).padStart(2, '0')}:21:00+08:00`,
    image: `https://images.unsplash.com/${photos[index % photos.length]}?auto=format&fit=crop&w=640&q=80`,
  }
})


