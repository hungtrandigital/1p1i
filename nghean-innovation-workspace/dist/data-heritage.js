/* Lịch sử và sáng kiến xứ Nghệ ở trang Bảng vàng. Đây là thông tin có thật, khác với các đề bài mẫu.
   Mỗi mục cần nguồn mở được; con số, năm, tên người và tên giải phải có trong nguồn. Điều các nguồn nói khác nhau thì bỏ hoặc ghi rõ.
   when: thời gian, name: tên, place: nơi, text: lời kể, by: nơi ghi nhận; mỗi trường là [tiếng Việt, tiếng Anh]. src: [tên nguồn, đường dẫn]. */
const HERITAGE = {
  past: [
    {
      when: ['Khoảng 2.000–2.500 năm trước', 'About 2,000–2,500 years ago'],
      name: ['Đồ đồng Làng Vạc', 'The bronzes of Làng Vạc'],
      place: ['Vùng Thái Hòa, Nghệ An', 'Thái Hòa area, Nghệ An'],
      text: ['Cư dân Đông Sơn bên sông Hiếu để lại trống đồng, vũ khí, công cụ và đồ trang sức. Tay nghề của họ còn thấy rõ trên chiếc muôi có cán đúc hình voi: lòng muôi từng thủng một lỗ và đã được người xưa hàn lại bằng đồng.', 'Đông Sơn people living by the Hiếu river left bronze drums, weapons, tools and jewellery. Their skill still shows in a ladle with an elephant cast on its handle: the bowl once had a hole, and its owners repaired it with bronze.'],
      by: ['Di tích quốc gia năm 1999. Muôi cán voi và dao găm cán rắn ngậm chân voi là bảo vật quốc gia từ năm 2017.', 'National relic since 1999. The elephant ladle and a dagger with a snake and elephant hilt became national treasures in 2017.'],
      src: [['Báo Văn Hóa', 'https://baovanhoa.vn/van-hoa/bao-ton-phat-huy-gia-tri-lich-su-van-hoa-di-tich-khao-co-hoc-lang-vac-31923.html'], ['VietNamNet', 'https://vietnamnet.vn/chiem-nguong-3-bao-vat-quoc-gia-quy-hiem-2513074.html'], ['Báo Quảng Ninh', 'https://baoquangninh.vn/can-canh-3-bao-vat-quoc-gia-co-nien-dai-hang-nghin-nam-tai-nghe-an-2369542.html']]
    },
    {
      when: ['Những thế kỷ trước Công nguyên', 'The last centuries BC'],
      name: ['Lò luyện sắt Đồng Mỏm', 'The iron furnaces of Đồng Mỏm'],
      place: ['Vùng Diễn Châu, Nghệ An', 'Diễn Châu area, Nghệ An'],
      text: ['Trong một hố khai quật rộng 115 m², các nhà khảo cổ gặp dấu vết của sáu lò luyện sắt, cùng quặng và xỉ. Các lò nằm sát nhau như một xưởng chuyên nghề, cho thấy người xưa ở đây đã tự luyện sắt từ quặng.', 'In a single 115 m² trench, archaeologists found traces of six iron-smelting furnaces, with ore and slag. The furnaces stood close together like a specialised workshop, showing that people here were already making iron from ore.'],
      by: ['Các nhà khảo cổ xếp vào văn hóa Đông Sơn.', 'Dated by archaeologists to the Đông Sơn culture.'],
      src: [['Báo Nghệ An', 'https://baonghean.vn/thoi-dai-hung-vuong-tren-dat-nghe-10294597.html'], ['Báo Tin tức', 'https://baotintuc.vn/di-tim-ong-to-nghe-ren-bai-cuoi-post437638.html']]
    },
    {
      when: ['Thế kỷ VII–VIII', '7th–8th century'],
      name: ['Tháp Nhạn và hộp vàng đựng xá lị', 'Tháp Nhạn and its gold reliquary'],
      place: ['Vùng Nam Đàn, Nghệ An', 'Nam Đàn area, Nghệ An'],
      text: ['Ngôi tháp Phật giáo này xây bằng gạch chồng khít lên nhau, không dùng vôi vữa; nay còn phần chân tháp. Cuộc khai quật năm 1985–1986 tìm thấy bên trong một hộp vàng nặng khoảng 200 g, chế tác bằng kỹ thuật tán dập nguội.', 'This Buddhist tower was built of tightly laid bricks without mortar; its base survives. The 1985–1986 excavation found a gold box of about 200 g inside, shaped by cold hammering.'],
      by: ['Hộp đựng xá lị là bảo vật quốc gia từ tháng 12/2017.', 'The reliquary became a national treasure in December 2017.'],
      src: [['Dân trí', 'https://dantri.com.vn/doi-song/dau-tich-thap-co-nghin-nam-noi-phat-hien-chiec-hop-bang-vang-20260609104715969.htm'], ['Tiền Phong', 'https://tienphong.vn/lan-dau-trung-bay-bao-vat-quoc-gia-hop-dung-xa-li-thap-nhan-post1891802.tpo']]
    },
    {
      when: ['Từ năm 983', 'From 983'],
      name: ['Kênh nhà Lê và đoạn Kênh Sắt', 'The Lê dynasty canal and its Iron Canal section'],
      place: ['Từ Hoàng Mai tới Vinh, Nghệ An', 'From Hoàng Mai to Vinh, Nghệ An'],
      text: ['Vua Lê Hoàn cho khởi đào, các triều sau làm tiếp, nối sông tự nhiên thành đường thủy qua bốn tỉnh; đoạn Nghệ An dài khoảng 128 km. Theo tư liệu địa phương, Kênh Sắt nhiều đời vướng đá và quặng rắn, đến năm 1866 mới thông nhờ Nguyễn Trường Tộ chỉ cách đào. Kênh giúp thuyền bè đi lại, tưới ruộng và thoát lũ.', 'King Lê Hoàn began it and later dynasties continued, linking natural rivers into a waterway through four provinces; about 128 km lie in Nghệ An. Local records say hard rock and ore blocked the Iron Canal for generations, until Nguyễn Trường Tộ showed how to dig it in 1866. The canal carried boats, watered fields and drained floods.'],
      by: ['Đoạn qua Nghệ An là di tích lịch sử quốc gia từ năm 2016.', 'The Nghệ An section has been a national historical relic since 2016.'],
      src: [['Sài Gòn Giải Phóng', 'https://www.sggp.org.vn/huyen-thoai-dong-kenh-ngan-tuoi-post21619.html'], ['VietnamPlus', 'https://www.vietnamplus.vn/kenh-nha-le-ky-cong-thuy-dao-tuyen-giao-thong-huyet-mach-tu-khat-vong-dung-nuoc-post1125115.vnp']]
    },
    {
      when: ['Hàng trăm năm, theo lời kể của làng', 'Hundreds of years, by village tradition'],
      name: ['Thổ cẩm người Thái ở Hoa Tiến', 'Thai brocade of Hoa Tiến'],
      place: ['Vùng Quỳ Châu, Nghệ An', 'Quỳ Châu area, Nghệ An'],
      text: ['Người làng tự trồng dâu, trồng bông, nuôi tằm, kéo sợi, nhuộm, dệt và thêu. Từ cây, củ, quả quanh nhà, đến nay nghệ nhân đã chế được 52 màu nhuộm. Nghề mẹ dạy con này giúp nhiều gia đình có thêm thu nhập.', 'Villagers grow mulberry and cotton, raise silkworms, then spin, dye, weave and embroider. From local plants, roots and fruit, artisans have now developed 52 dye colours. Taught by mothers to their daughters, the craft adds to many family incomes.'],
      by: ['Làng nghề cấp tỉnh năm 2009. Nghề dệt thổ cẩm của người Thái tại Nghệ An là di sản văn hóa phi vật thể quốc gia từ năm 2025.', 'Provincial craft village in 2009. Thai brocade weaving in Nghệ An joined the national intangible heritage list in 2025.'],
      src: [['Nhân Dân', 'https://nhandan.vn/thenh-thang-mien-tho-cam-post798248.html'], ['Nông nghiệp và Môi trường', 'https://nongnghiepmoitruong.vn/nghe-det-tho-cam-duoc-cong-nhan-di-san-van-hoa-phi-vat-the-quoc-gia-d757702.html']]
    },
    {
      when: ['Ghi danh năm 2014', 'Inscribed in 2014'],
      name: ['Dân ca ví, giặm Nghệ Tĩnh', 'Ví and Giặm folk songs of Nghệ Tĩnh'],
      place: ['Chung của Nghệ An và Hà Tĩnh', 'Shared by Nghệ An and Hà Tĩnh'],
      text: ['Người dân hát khi cấy lúa, chèo thuyền, chằm nón, ru con, bằng chính giọng nói quê mình và không cần nhạc đệm. Câu hát làm việc nặng nhẹ đi, và truyền cách sống từ đời này sang đời khác.', 'People sing them while planting rice, rowing boats, making hats or lulling children, in their own dialect and without instruments. The songs ease hard work and pass values from one generation to the next.'],
      by: ['UNESCO ghi danh là di sản văn hóa phi vật thể đại diện của nhân loại.', 'On the UNESCO Representative List of the Intangible Cultural Heritage of Humanity.'],
      src: [['UNESCO', 'https://ich.unesco.org/en/RL/v-and-gim-folk-songs-of-ngh-tnh-01008']]
    }
  ],
  recent: []
};
