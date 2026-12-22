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
  recent: [
    {
      when: ['2014', '2014'],
      name: ['Thang nâng tự hãm khi đứt cáp', 'A lift that stops itself if the cable snaps'],
      place: ['Lê Duy Hoan, vùng Nghĩa Đàn', 'Lê Duy Hoan, Nghĩa Đàn area'],
      text: ['Sau gần 30 lần thử, ông làm ra chiếc thang nâng đầu tiên vào năm 2014. Bộ hãm dùng chính sức nặng của tải để ghìm lại, nên khi đứt cáp, cabin dừng ngay chứ không rơi. Người dùng thang được an toàn hơn.', 'After almost 30 attempts, he completed his first lift in 2014. Its brake uses the weight of the load itself, so if the cable snaps the cabin stops at once instead of falling. That makes it safer for the people who use it.'],
      by: ['Bằng giải pháp hữu ích số 2-0001296, năm 2015. Giải Nhì một cuộc thi đổi mới sáng tạo của tỉnh năm 2018.', 'Utility solution patent no. 2-0001296, 2015. Second prize in a provincial innovation contest in 2018.'],
      src: [['Báo Nghệ An', 'https://baonghean.vn/cu-ong-huyen-mien-nui-nghe-an-sang-che-thanh-cong-thang-nang-ha-an-toan-10183584.html'], ['Cục Sở hữu trí tuệ', 'https://ipvietnam.gov.vn/en/sang-che-giai-phap-huu-ich-cua-tung-tinh-thanh/-/asset_publisher/RabsG6XgXCAK/content/sang-che-giai-phap-huu-ich-nghe-an?inheritRedirect=false']]
    },
    {
      when: ['2019', '2019'],
      name: ['Giống lúa tím Vĩnh Hòa 1', 'Vĩnh Hòa 1 purple rice'],
      place: ['Thương binh Phan Văn Hòa và cộng sự, vùng Yên Thành', 'War veteran Phan Văn Hòa and colleagues, Yên Thành area'],
      text: ['Từ một giống lúa địa phương ở vùng núi Quỳ Châu, ông và cộng sự chọn lọc rồi làm thuần thành giống lúa có thân và hạt màu tím. Giống lúa quê được giữ lại, và nông dân có thêm một loại gạo riêng để trồng và bán.', 'From a local rice in the Quỳ Châu mountains, he and his colleagues selected and purified a variety with purple stems and grains. A home-grown rice was kept alive, and farmers gained a distinctive crop to grow and sell.'],
      by: ['Được công nhận là giống lúa quốc gia năm 2019. Giải Nhất Hội thi Sáng tạo kỹ thuật Nghệ An 2024–2025.', 'Recognised as a national rice variety in 2019. First prize, Nghệ An Technical Innovation Contest 2024–2025.'],
      src: [['Liên hiệp Hội Nghệ An', 'https://lienhiepkhktnghean.org.vn/thong-tin-khoa-hoc/nghien-cuu-va-ung-dung-khoa-hoc-va-cong-nghe/nghien-cuu-chon-tao-khao-nghiem-san-xuat-giong-lua-dinh-duong-thao-duoc-vinh-hoa-1-giai-phap-ky-thuat-dat-giai-nhat-hoi-thi-sang-tao-ky-thuat-tinh-nghe-an-nam-2024-2025-762.html'], ['Báo Quân khu 4', 'https://baoquankhu4.com.vn/chinh-tri/thuong-binh-phan-van-hoa-viet-tiep-chien-cong-tren-dong-lua-que-huong.html']]
    },
    {
      when: ['2020', '2020'],
      name: ['AI đọc ảnh mô hạch bạch huyết', 'AI that reads lymph node images'],
      place: ['Học sinh Trường THPT chuyên Phan Bội Châu, Vinh', 'Students of Phan Bội Châu High School for the Gifted, Vinh'],
      text: ['Hai học sinh lớp 11 dạy máy tính nhận ra dấu hiệu ung thư di căn trên ảnh mẫu mô. Đây là đề tài nghiên cứu của học sinh, chưa phải công cụ chẩn đoán, nhưng cho thấy học sinh phổ thông xứ Nghệ có thể làm việc với công nghệ mới.', 'Two grade 11 students trained a computer to spot signs of spreading cancer in tissue images. This is a student research project, not a diagnostic tool, but it shows what school students in Nghệ An can do with new technology.'],
      by: ['Giải Nhất Cuộc thi Khoa học kỹ thuật cấp quốc gia học sinh trung học, năm học 2019–2020.', 'First prize, national science and engineering fair for secondary students, 2019–2020 school year.'],
      src: [['Dân trí', 'https://dantri.com.vn/giao-duc/11-du-an-doat-giai-nhat-cuoc-thi-khoa-hoc-ky-thuat-cap-quoc-gia-20200620121753548.htm'], ['Liên hiệp Hội Nghệ An', 'https://lienhiepkhktnghean.org.vn/tin-trong-tinh/nghe-an-gianh-giai-nhat-va-giai-ba-tai-cuoc-thi-khoa-hoc-ky-thuat-cap-quoc-gia-nam-hoc-2019-2020-63.html']]
    },
    {
      when: ['2021–2023', '2021–2023'],
      name: ['Gạch đất đồi tự khóa LEHO', 'LEHO interlocking earth bricks'],
      place: ['Hồ Xuân Vinh và cộng sự, vùng Quỳnh Lưu', 'Hồ Xuân Vinh and colleagues, Quỳnh Lưu area'],
      text: ['Dây chuyền ép đất đồi thành những viên gạch khớp vào nhau, không phải nung và không cần vữa kết dính như gạch thường. Gạch để bảy ngày là xây được, từ nguồn đất dễ tìm và rẻ.', 'The production line presses hill soil into bricks that lock together, with no kiln and no ordinary mortar joints. After seven days they are ready to build with, using soil that is cheap and easy to find.'],
      by: ['Bằng giải pháp hữu ích năm 2021. Giải Nhì Hội thi Sáng tạo kỹ thuật Nghệ An 2022–2023. Hồ Xuân Vinh nhận giải Quả Cầu Vàng năm 2021.', 'Utility solution patent in 2021. Second prize, Nghệ An Technical Innovation Contest 2022–2023. Hồ Xuân Vinh received the Golden Globe science award in 2021.'],
      src: [['Liên hiệp Hội Nghệ An', 'https://lienhiepkhktnghean.org.vn/hoi-thi-sang-tao/hoi-thi-sang-tao-khoa-hoc-ky-thuat-tinh-nghe-an/giai-phap-day-chuyen-cong-nghe-san-xuat-gach-dat-doi-leho-dat-giai-nhi-tai-hoi-thi-sang-toa-ky-thuat-nghe-an-nam-2022-2023-72.html'], ['Tiền Phong', 'https://tienphong.vn/vinh-danh-10-tai-nang-tre-qua-cau-vang-nam-2021-post1402603.tpo']]
    },
    {
      when: ['2023', '2023'],
      name: ['Dụng cụ mổ nội soi của bác sĩ tuyến huyện', 'A district doctor’s keyhole surgery tool'],
      place: ['Bác sĩ Nguyễn Văn Khanh, Trung tâm Y tế Anh Sơn', 'Dr Nguyễn Văn Khanh, Anh Sơn Medical Centre'],
      text: ['Chiếc cần đỡ tử cung giúp phẫu thuật viên nhận ra đúng vị trí khi mổ nội soi. Theo Báo Nghệ An, làm một chiếc hết khoảng 6 triệu đồng, trong khi hàng nước ngoài có loại tới 120 triệu, nên bệnh viện tuyến huyện cũng có dụng cụ để dùng.', 'This uterine support rod helps surgeons find the right position during keyhole surgery. Nghệ An Newspaper reports that one costs about 6 million đồng to make, against up to 120 million for a foreign model, which puts it within reach of a district hospital.'],
      by: ['Giải Nhất Giải thưởng Sáng tạo khoa học và công nghệ Nghệ An năm 2023.', 'First prize, Nghệ An Science and Technology Innovation Award 2023.'],
      src: [['Cổng thông tin Nghệ An', 'https://nghean.gov.vn/tin-noi-bat/trao-thuong-ton-vinh-20-nha-khoa-hoc-tieu-bieu-75-cong-trinh-sang-tao-khcn-va-10-giai-thuong-kho-605891'], ['Báo Nghệ An', 'https://baonghean.vn/sang-ngoi-y-duc-nguoi-thay-thuoc-xu-nghe-bai-3-10289167.html']]
    },
    {
      when: ['2026', '2026'],
      name: ['Lồng nuôi cá bằng nhựa HDPE', 'HDPE plastic fish cages'],
      place: ['Thạc sĩ Hoàng Văn Hợi, Nghệ An', 'Hoàng Văn Hợi, MSc, Nghệ An'],
      text: ['Người nuôi cá trên hồ quen dùng lồng gỗ, tre, vài năm đã hỏng. Rời giảng đường đại học, anh Hợi làm lồng nhựa chịu được mưa bão; theo tác giả, lồng dùng được 30–40 năm, còn lồng gỗ chỉ 3–5 năm.', 'Lake fish farmers used wood and bamboo cages that failed within a few years. Hợi left university teaching to build plastic cages that stand up to storms; he puts their life at 30–40 years, against 3–5 years for wood.'],
      by: ['Bằng độc quyền sáng chế số 1-0021425. Danh hiệu "Nhà khoa học của nhà nông" và giải Ba cuộc thi Sáng tạo kỹ thuật nhà nông toàn quốc năm 2026.', 'Invention patent no. 1-0021425. Named a "Scientist of the Farmers" and won third prize in the national farmers’ technical innovation contest in 2026.'],
      src: [['Báo Nghệ An', 'https://baonghean.vn/nghe-an-co-2-nha-khoa-hoc-cua-nha-nong-duoc-ton-vinh-nam-2026-10352619.html'], ['Dân trí', 'https://dantri.com.vn/lao-dong-viec-lam/roi-buc-giang-nguoi-dan-ong-che-tao-long-nuoi-ca-khong-lo-20261026112040198.htm'], ['Cục Sở hữu trí tuệ', 'https://ipvietnam.gov.vn/en/sang-che-giai-phap-huu-ich-cua-tung-tinh-thanh/-/asset_publisher/RabsG6XgXCAK/content/sang-che-giai-phap-huu-ich-nghe-an?inheritRedirect=false']]
    }
  ]
};
