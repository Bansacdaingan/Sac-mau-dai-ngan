import { CulturalQuestion, ExhibitId } from '../types/game';

export const CULTURAL_QUESTIONS: CulturalQuestion[] = [
  // GIAI ĐOẠN 1 – TRƯỚC CỬA NHÀ RÔNG (Đúng 1 câu hỏi mở đầu)
  {
    id: 'door',
    stage: 1,
    order: 1,
    zone: 'forest',
    areaName: 'Sân Nhà Rông',
    artifactTitle: 'Cửa Chính Nhà Rông',
    subtitle: 'Tổng quan Nhà Rông & văn hóa cộng đồng',
    effectType: 'door',
    prompt:
      'Trong đời sống truyền thống của nhiều dân tộc Bắc Tây Nguyên (như Ba Na, Gia Rai, Xơ Đăng), Nhà Rông giữ vai trò chính là gì?',
    options: [
      'Ngôi nhà chung của cả buôn làng để hội họp, tiếp khách và sinh hoạt cộng đồng',
      'Nơi ở riêng dành cho một gia đình đông con cháu nhất trong làng',
      'Kho chứa thóc lúa và nông cụ chung của vùng đồng bằng ven biển',
      'Trạm dừng chân tạm thời cho thương nhân đi qua rừng sâu',
    ],
    correctIndex: 0,
    hint: 'Hãy nghĩ đến không gian tập trung đông người nhất ở trung tâm mỗi buôn làng Tây Nguyên.',
    explanation:
      'Nhà Rông là ngôi nhà cộng đồng thiêng liêng nằm ở vị trí trung tâm buôn làng, nơi diễn ra hội họp, lễ hội, tiếp khách quý và truyền dạy phong tục cho thế hệ trẻ.',
  },

  // GIAI ĐOẠN 2 – BÊN TRONG NHÀ RÔNG (Đúng 9 câu hỏi: 2 T'rưng, 2 Cồng chiêng, 2 Nông cụ, 2 Thổ cẩm, 1 Kiến trúc)
  {
    id: 'trung_1',
    stage: 2,
    order: 2,
    zone: 'rong_interior',
    areaName: 'Khu vực Đàn T’rưng',
    artifactTitle: 'Đàn T’rưng Tre Nứa',
    subtitle: 'Cấu tạo nhạc cụ gõ truyền thống',
    effectType: 'trung',
    prompt:
      'Bộ ống phát âm của cây đàn T’rưng truyền thống được chế tác chủ yếu từ nguyên liệu tự nhiên nào?',
    options: [
      'Các ống tre, nứa già có độ dài và đường kính khác nhau được vát một đầu',
      'Những thanh kim loại đồng đúc uốn cong treo thành hàng',
      'Các phiến đá suối phẳng gọt mỏng xếp trên giá gỗ',
      'Vỏ quả bầu khô nối với dây tơ tằm kéo căng',
    ],
    correctIndex: 0,
    hint: 'Quan sát các ống tròn có đốt và đầu vát nghiêng buộc thành dãy trên khung đàn.',
    explanation:
      'Đàn T’rưng được làm từ các ống tre hoặc nứa có kích thước lớn nhỏ, dài ngắn khác nhau. Mỗi ống được vát miệng tạo cao độ riêng khi gõ bằng dùi.',
  },
  {
    id: 'trung_2',
    stage: 2,
    order: 3,
    zone: 'rong_interior',
    areaName: 'Khu vực Đàn T’rưng',
    artifactTitle: 'Giá Đàn & Dùi Gõ T’rưng',
    subtitle: 'Âm thanh núi rừng trong đời sống',
    effectType: 'trung',
    prompt:
      'Âm thanh trong trẻo, vang vọng của đàn T’rưng thường gợi liên tưởng đến hình ảnh nào của đại ngàn Tây Nguyên?',
    options: [
      'Tiếng suối chảy qua ghềnh đá, tiếng gió reo và nhịp sống nương rẫy',
      'Tiếng sóng biển vỗ bờ cát vào lúc bình minh',
      'Tiếng chuông đồng ngân vang trong phố thị cổ',
      'Tiếng sấm rền kéo dài suốt mùa đông giá rét',
    ],
    correctIndex: 0,
    hint: 'Nhạc cụ này gắn liền với chòi rẫy và dòng nước giữa rừng núi Tây Nguyên.',
    explanation:
      'Tiếng đàn T’rưng trong trẻo như tiếng suối róc rách và gió rừng. Trước đây, đồng bào thường chơi đàn ngay trên chòi rẫy để giải trí và xua đuổi chim thú.',
  },
  {
    id: 'gong_1',
    stage: 2,
    order: 4,
    zone: 'rong_interior',
    areaName: 'Khu vực Cồng Chiêng',
    artifactTitle: 'Dàn Cồng (Chiêng Có Núm)',
    subtitle: 'Phân biệt cồng và chiêng Tây Nguyên',
    effectType: 'gong',
    prompt:
      'Trong bộ nhạc cụ đồng truyền thống Tây Nguyên, điểm dễ nhận biết nhất để phân biệt "cồng" với "chiêng" là gì?',
    options: [
      'Cồng có núm tròn nhô lên ở chính giữa, còn chiêng có mặt phẳng không núm',
      'Cồng làm bằng gỗ mít nguyên khối, còn chiêng làm bằng tre nứa',
      'Cồng luôn có hình vuông bốn góc, còn chiêng có hình tam giác',
      'Cồng chỉ dùng một chiếc duy nhất, không bao giờ đi theo dàn',
    ],
    correctIndex: 0,
    hint: 'Hãy nhìn kỹ phần tâm ở chính giữa mặt chiếc nhạc cụ đồng treo trên giá.',
    explanation:
      'Cả cồng và chiêng đều chế tác từ hợp kim đồng, nhưng chiếc có núm nhô ở tâm gọi là cồng, còn chiếc mặt phẳng không núm gọi là chiêng.',
  },
  {
    id: 'gong_2',
    stage: 2,
    order: 5,
    zone: 'rong_interior',
    areaName: 'Khu vực Cồng Chiêng',
    artifactTitle: 'Bộ Chiêng Bằng Truyền Thống',
    subtitle: 'Di sản văn hóa phi vật thể của nhân loại',
    effectType: 'gong',
    prompt:
      'Không gian văn hóa Cồng chiêng Tây Nguyên được UNESCO vinh danh là Di sản văn hóa phi vật thể đại diện của nhân loại vào năm nào?',
    options: ['Năm 2005', 'Năm 1992', 'Năm 2014', 'Năm 2021'],
    correctIndex: 0,
    hint: 'Sự kiện ghi danh Kiệt tác truyền khẩu và phi vật thể nhân loại diễn ra vào giữa thập niên 2000.',
    explanation:
      'Ngày 25/11/2005, Không gian văn hóa Cồng chiêng Tây Nguyên được UNESCO công nhận là Kiệt tác truyền khẩu và phi vật thể của nhân loại, gắn bó mật thiết với vòng đời và lễ hội buôn làng.',
  },
  {
    id: 'tools_1',
    stage: 2,
    order: 6,
    zone: 'rong_interior',
    areaName: 'Khu vực Nông Cụ',
    artifactTitle: 'Gùi Đan Mây Tre Truyền Thống',
    subtitle: 'Vật dụng gắn liền với lao động nương rẫy',
    effectType: 'tools',
    prompt:
      'Chiếc gùi đan bằng mây tre có hai quai đeo vai được cư dân Tây Nguyên sử dụng chủ yếu để làm gì?',
    options: [
      'Đeo sau lưng để gùi nông sản, củi, nước khi lên nương rẫy hoặc đi rừng',
      'Đặt cố định dưới suối sâu làm lồng bắt cá lớn',
      'Làm mũ đội đầu che nắng trong các nghi lễ múa xoang',
      'Làm trống gõ nhịp thay cho nhạc cụ dây',
    ],
    correctIndex: 0,
    hint: 'Hai quai đeo giúp người đi rừng rảnh đôi tay khi leo dốc núi.',
    explanation:
      'Đeo gùi trên lưng giúp người dân giữ thăng bằng tốt và rảnh hai tay khi di chuyển qua đường dốc núi rừng để thu hoạch lúa, bắp hoặc lấy nước suối.',
  },
  {
    id: 'tools_2',
    stage: 2,
    order: 7,
    zone: 'rong_interior',
    areaName: 'Khu vực Nông Cụ',
    artifactTitle: 'Gậy Chọc Lỗ & Dụng Cụ Đan Lát',
    subtitle: 'Kỹ thuật canh tác nương rẫy bền vững',
    effectType: 'tools',
    prompt:
      'Khi gieo lúa trên đất dốc ở Tây Nguyên, công dụng chính của chiếc gậy chọc lỗ truyền thống là gì?',
    options: [
      'Tạo lỗ nhỏ trên mặt đất để tra hạt giống mà không làm xới tung, xói mòn đất dốc',
      'Đo độ sâu của lòng sông trước khi bắc cầu treo',
      'Dùng làm khung căng sợi bông khi dệt vải thổ cẩm',
      'Gõ lên vách gỗ để báo hiệu giờ nghỉ trưa',
    ],
    correctIndex: 0,
    hint: 'Canh tác trên sườn đồi cần giữ chặt lớp đất màu khi mùa mưa tới.',
    explanation:
      'Kỹ thuật chọc lỗ tra hạt bằng gậy gỗ giúp giữ nguyên kết cấu lớp đất mặt trên sườn đồi, hạn chế rửa trôi đất màu trong mùa mưa cao nguyên.',
  },
  {
    id: 'brocade_1',
    stage: 2,
    order: 8,
    zone: 'rong_interior',
    areaName: 'Khu vực Thổ Cẩm',
    artifactTitle: 'Thổ Cẩm & Khung Dệt Ba Na',
    subtitle: 'Chất liệu bông và màu nhuộm từ thiên nhiên',
    effectType: 'brocade',
    prompt:
      'Theo truyền thống, đồng bào Tây Nguyên thường dệt vải thổ cẩm từ loại sợi nào và tạo màu bằng nguyên liệu gì?',
    options: [
      'Sợi bông tự trồng trên rẫy, nhuộm màu từ vỏ cây, lá rừng, củ và bùn tự nhiên',
      'Sợi nilon tổng hợp pha với sơn dầu công nghiệp',
      'Sợi len cừu nhập khẩu nhuộm màu hóa học',
      'Sợi rơm khô bện lại không qua công đoạn nhuộm màu',
    ],
    correctIndex: 0,
    hint: 'Mọi nguyên liệu tạo nên sợi vải và sắc đỏ, đen, chàm đều lấy từ nương rẫy và cánh rừng.',
    explanation:
      'Người phụ nữ thu hái bông trên rẫy, xe sợi thủ công rồi nhuộm màu chàm từ lá rừng, sắc đỏ nâu từ vỏ cây, màu đen từ bùn non để dệt nên tấm thổ cẩm bền đẹp.',
  },
  {
    id: 'brocade_2',
    stage: 2,
    order: 9,
    zone: 'rong_interior',
    areaName: 'Khu vực Thổ Cẩm',
    artifactTitle: 'Trang Phục & Tấm Choàng Gia Rai',
    subtitle: 'Ngôn ngữ hoa văn riêng của từng dân tộc',
    effectType: 'brocade',
    prompt:
      'Nhận định nào sau đây đúng về hoa văn trên thổ cẩm truyền thống của các dân tộc Tây Nguyên?',
    options: [
      'Mỗi dân tộc có bố cục đường nét, dải hoa văn đối xứng và sắc thái riêng phản ánh thiên nhiên, đời sống',
      'Tất cả các dân tộc Tây Nguyên đều dùng chung đúng một mẫu hoa văn rồi đổi màu',
      'Hoa văn chỉ được vẽ bằng bút lông lên mặt vải sau khi may xong',
      'Thổ cẩm truyền thống hoàn toàn trơn một màu, không có họa tiết hình học',
    ],
    correctIndex: 0,
    hint: 'Mỗi cộng đồng như Ba Na, Gia Rai, Xơ Đăng đều gửi gắm dấu ấn bản sắc riêng qua từng đường dệt.',
    explanation:
      'Hoa văn thổ cẩm được tạo ngay trong quá trình dệt đan sợi, mô phỏng hình mặt trời, sóng nước, cây cối, chim thú với bố cục đặc trưng riêng biệt của từng dân tộc.',
  },
  {
    id: 'architecture',
    stage: 2,
    order: 10,
    zone: 'rong_interior',
    areaName: 'Không gian Sinh hoạt & Kiến trúc',
    artifactTitle: 'Bếp Lửa Thiêng & Cột Cái Nhà Rông',
    subtitle: 'Kiến trúc mái cao vút & trái tim buôn làng',
    effectType: 'architecture',
    prompt:
      'Vì sao phần mái của Nhà Rông truyền thống được dựng rất cao và dốc vút lên bầu trời?',
    options: [
      'Giúp thoát nước mưa nhanh, thông thoáng khói bếp lửa, chống gió bão và tượng trưng cho khát vọng vươn lên',
      'Để tích trữ tuyết vào mùa đông trên đỉnh mái nhà',
      'Để làm tháp quan sát tàu thuyền ngoài khơi xa',
      'Vì đồng bào không sử dụng cột gỗ nên buộc phải dựng mái thật nhọn',
    ],
    correctIndex: 0,
    hint: 'Hãy nghĩ đến khí hậu mưa nắng cao nguyên, bếp lửa bên trong và ý nghĩa tinh thần của ngôi nhà chung.',
    explanation:
      'Mái Nhà Rông cao vút vừa thích ứng với khí hậu cao nguyên (thoát mưa nhanh, thoáng khói bếp giữ ấm), vừa là biểu tượng uy nghi cho sức mạnh đoàn kết của cả buôn làng.',
  },
];

export const QUESTION_BY_ID: Record<ExhibitId, CulturalQuestion> =
  CULTURAL_QUESTIONS.reduce(
    (acc, q) => {
      acc[q.id] = q;
      return acc;
    },
    {} as Record<ExhibitId, CulturalQuestion>
  );
