import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileDown, FileText, X } from 'lucide-react';
import { createReportDocxBlobUrl, REPORT_DOCX_FILENAME } from '../data/reportDocx';
import { soundManager } from '../engine/audio';

interface TurnItem {
  num: number;
  title: string;
  userParagraphs: string[];
  assistantParagraphs: string[];
  note?: string;
}

const REPORT_TURNS: TurnItem[] = [
  {
    num: 1,
    title: 'Thêm nút hướng dẫn & cho phép kéo cuộn phần câu hỏi',
    userParagraphs: [
      'Thêm nút hướng dẫn. Phần câu hỏi nút để chuyển sang câu tiếp theo cho phép kéo lên kéo xuống',
    ],
    assistantParagraphs: [
      'Đã tích hợp nút “Hướng dẫn” trên thanh điều khiển góc trên bên phải mở cửa sổ hướng dẫn chơi (GuideModal) gồm mục tiêu hành trình, điều khiển máy tính, điều khiển cảm ứng/chuột, chế độ Ngày/Đêm và âm thanh.',
      'Hộp thoại câu hỏi (QuizModal) đã được thiết kế dạng khung cuộn dọc mượt mà, tự động cuộn tới phần phản hồi đúng/sai và nút chuyển câu tiếp theo trên cả điện thoại lẫn máy tính.',
    ],
    note: 'Phản hồi gốc lượt 1 đã được nén khỏi lịch sử; nội dung phản ánh tính năng thực tế đang chạy trong dự án.',
  },
  {
    num: 2,
    title: 'Nút di chuyển 360°, tăng ánh sáng, thêm lá rụng & cỏ, hoàn thiện game',
    userParagraphs: [
      'Nút di chuyển 360 độ, ánh sáng thêm, nhiều lá rụng, nhiều cỏ hơn. Hoàn thành game',
    ],
    assistantParagraphs: [
      'Đã xây dựng cần điều khiển xoay tự do ở góc dưới bên trái kèm hỗ trợ bàn phím WASD/mũi tên.',
      'Đã tăng cường ánh sáng ngoài trời, bổ sung mật độ cỏ, lá rụng và hoàn thiện luồng chơi trọn vẹn 10/10 câu hỏi di sản kèm màn hình chiến thắng và pháo hoa 7 màu.',
    ],
    note: 'Phản hồi gốc lượt 2 đã được nén khỏi lịch sử; nội dung phản ánh tính năng thực tế đang chạy trong dự án.',
  },
  {
    num: 3,
    title: 'Bỏ chữ “360 độ” hiển thị trên giao diện cần điều khiển',
    userParagraphs: ['K ghi 360 độ'],
    assistantParagraphs: [
      'Đã lược bỏ nhãn chữ “360 độ” hiển thị trực tiếp trên giao diện cần điều khiển để màn hình gọn gàng, sạch mắt hơn.',
    ],
    note: 'Phản hồi gốc lượt 3 đã được nén khỏi lịch sử; nội dung phản ánh tính năng thực tế đang chạy trong dự án.',
  },
  {
    num: 4,
    title: 'Lồng âm thanh vào video mở đầu (intro)',
    userParagraphs: [
      'Lồng thêm âm thanh vào video mở đầu (kèm video /assets/aistudio/gemini_generated_video_a06a2a71_06cc072b.mp4)',
    ],
    assistantParagraphs: [
      'Đã tích hợp phát video mở đầu kèm âm thanh gốc tại màn hình mở đầu, xử lý chính sách tự động phát (autoplay) của trình duyệt và tự bật tiếng ngay ở thao tác chạm/nhấn phím đầu tiên, kèm nút “Bỏ qua” chuyển mượt vào game.',
    ],
    note: 'Phản hồi gốc lượt 4 đã được nén khỏi lịch sử; nội dung phản ánh tính năng thực tế đang chạy trong dự án.',
  },
  {
    num: 5,
    title: 'Hạ tông màu trong Nhà Rông & chỉnh lại đáp án gần gũi hơn',
    userParagraphs: [
      'Làm bên trong nhà rông hạ  màu xuống. Sửa lại các đáp án cho gần gủi liên quan hơn',
    ],
    assistantParagraphs: [
      'Đã hạ độ sáng môi trường và ánh sáng nền bên trong Nhà Rông sang tông gỗ nâu trầm ấm để hiện vật nổi bật tự nhiên hơn.',
      'Đã rà soát và biên tập lại các phương án trả lời trong bộ 10 câu hỏi cho gần gũi, dễ hiểu và gắn với văn hóa các dân tộc Tây Quảng Ngãi hơn.',
    ],
    note: 'Phản hồi gốc lượt 5 đã được nén khỏi lịch sử; nội dung phản ánh tính năng thực tế đang chạy trong dự án.',
  },
  {
    num: 6,
    title: 'Tích hợp hệ thống âm thanh hoàn chỉnh (BGM, SFX, Mute/Volume)',
    userParagraphs: [
      'Hãy tích hợp hệ thống âm thanh hoàn chỉnh cho game/intro "Sắc Màu Đại Ngàn" (chủ đề Tây Quảng Ngãi, cồng chiêng, thổ cẩm, đại ngàn):',
      '1. Nhạc nền & Intro (BGM): Hỗ trợ phát file /assets/audio/bgm-dai-ngan.mp3 (lặp vô hạn, âm lượng mặc định 0.35) và tiếng cồng chiêng mở màn /assets/audio/gong-intro.mp3 khi bấm Bắt đầu; fallback sang bộ tổng hợp Web Audio API nếu chưa có file.',
      '2. Hiệu ứng tương tác (SFX): Âm thanh click chọn đáp án/mảnh ghép thổ cẩm, trả lời đúng, trả lời sai, hoàn thành màn chơi.',
      '3. Quy tắc trình duyệt & Điều khiển: Mở khóa AudioContext ngay lần chạm/click đầu tiên; nút Bật/Tắt cố định góc trên cùng, thanh trượt âm lượng, lưu localStorage, không chồng âm khi bấm liên tục.',
    ],
    assistantParagraphs: [
      'Đã xây dựng SoundManager hỗ trợ mở khóa AudioContext ngay ở tương tác đầu tiên, lưu trạng thái tắt tiếng/âm lượng vào localStorage, đầy đủ SFX chống chồng âm và nút Bật/Tắt + thanh trượt âm lượng cố định ở góc trên bên phải.',
    ],
    note: 'Phản hồi gốc lượt 6 đã được nén khỏi lịch sử; phần BGM được nâng cấp hoàn thiện thêm ở Lượt 10.',
  },
  {
    num: 7,
    title: 'Thêm nhạc nền nhẹ nhàng cho game',
    userParagraphs: ['Thêmm nhạc nền nhẹ nhàng cho game'],
    assistantParagraphs: [
      'Đã bổ sung lớp nhạc nền ngũ cung êm dịu kết hợp âm thanh thiên nhiên đại ngàn chạy liên tục trong lúc khám phá.',
    ],
    note: 'Phản hồi gốc lượt 7 đã được nén khỏi lịch sử; nội dung phản ánh tính năng thực tế đang chạy trong dự án.',
  },
  {
    num: 8,
    title: 'Tăng độ sáng đèn chiếu xuống trong Nhà Rông',
    userParagraphs: ['Làm cho ánh sáng của đèn chiếu xuống sáng'],
    assistantParagraphs: [
      'Đã tăng cường độ đèn chiếu rọi (SpotLight) chiếu từ trần xuống các khu vực hiện vật trong Nhà Rông để hiện vật hiện lên rõ nét.',
    ],
    note: 'Phản hồi gốc lượt 8 đã được nén khỏi lịch sử; nội dung phản ánh tính năng thực tế đang chạy trong dự án.',
  },
  {
    num: 9,
    title: 'Xóa cột ngang trong Nhà Rông',
    userParagraphs: ['Xóa cái cột ngang ở trong nhà rông'],
    assistantParagraphs: [
      'Đã gỡ bỏ thanh xà/cột ngang chắn tầm nhìn bên trong không gian Nhà Rông, giúp góc quan sát thông thoáng và sang trọng hơn.',
    ],
    note: 'Phản hồi gốc lượt 9 đã được nén khỏi lịch sử; nội dung phản ánh tính năng thực tế đang chạy trong dự án.',
  },
  {
    num: 10,
    title: 'Prompt tổng hợp nâng cấp toàn diện 4 hạng mục',
    userParagraphs: [
      'Nâng cấp dự án game 3D "Sắc màu đại ngàn" theo các yêu cầu chính xác sau (tuyệt đối không xóa, không làm hỏng các tính năng và bố cục hiện có):',
      '1. Không gian bên trong Nhà Rông: Giữ nguyên bố cục, kiến trúc và ánh sáng ấm; thay thổ cẩm tự vẽ bằng 2 ảnh tư liệu thật assets/textures/tho_cam_jrai.jpg (Jrai) và assets/textures/tho_cam_xodang.jpg (Xơ Đăng) dùng TextureLoader (SRGBColorSpace), giữ nguyên tỉ lệ, tăng roughness, không vẽ đè; bảng chú thích sắc nét, giảm lóa đèn chiếu cục bộ.',
      '2. Không gian bên ngoài sân Nhà Rông: Giảm lớp sương/ánh sáng xanh trắng làm bệt màu; cân bằng màu tự nhiên (đất nện, tán cây, đá, bóng đổ), tinh chỉnh gọn tỷ lệ cây nêu, bậc thang và cảnh quan xung quanh.',
      '3. Góc nhìn 3D & Nút tùy chọn góc nhìn: Thêm nút "Góc nhìn 3D" nhỏ gọn ở góc phải trên; chuyển mượt bằng lerp/damping giữa 4 chế độ (Toàn cảnh, Góc nhìn thứ nhất FPS, Theo nhân vật TPS, Cận cảnh hiện vật); khóa va chạm camera không xuyên tường/cột/mái Nhà Rông.',
      '4. Âm thanh: Tách riêng BGM và SFX, unlock AudioContext ngay thao tác chạm/click đầu tiên; tự động resume() khi visibilitychange hoặc chuyển cảnh Trong ↔ Ngoài; nhạc nền núi rừng Web Audio 4 lớp vô hạn (gió pink noise lọc LFO, pad D3–A3–E4, sáo/đàn T’rưng ngũ cung ngẫu nhiên, cồng đồng xa); âm lượng ngoài sân ~0.85 và trong Nhà Rông dịu lại ~0.45; giữ âm thanh intro đồng bộ kênh SFX.',
    ],
    assistantParagraphs: [
      'Đã nâng cấp hoàn chỉnh game 3D Sắc Màu Đại Ngàn theo đúng cả 4 hạng mục mà vẫn giữ nguyên toàn bộ bố cục, ánh sáng ấm trong Nhà Rông và các tính năng hiện có:',
      '1. Bên trong Nhà Rông: Đã thay hoàn toàn thổ cẩm tự vẽ bằng 2 ảnh tư liệu thật cho khu trưng bày Jrai và Xơ Đăng với bề mặt vải lì tự nhiên, giữ đúng tỉ lệ khung hình; đồng thời tăng độ sắc nét chữ bảng chú thích và giảm lóa đèn chiếu cục bộ.',
      '2. Sân Nhà Rông & Cảnh quan bên ngoài: Đã giảm lớp sương xanh trắng gây bệt màu, cân bằng lại sắc độ tự nhiên cho sân đất nện, tán cây, đá suối, bóng đổ cùng tỉ lệ cây nêu và bậc thang hài hòa với không gian bên trong.',
      '3. Góc nhìn 3D & Chống xuyên vật thể: Đã thêm nút Góc nhìn 3D nhỏ gọn ở góc phải trên để chuyển mượt giữa 4 chế độ (Toàn cảnh, Góc nhìn thứ nhất, Theo nhân vật, Cận cảnh hiện vật) kèm khóa va chạm camera để không xuyên qua vách gỗ, cột hay mái Nhà Rông.',
      '4. Hệ thống âm thanh & Nhạc nền núi rừng vô hạn: Đã tách riêng kênh nhạc nền (BGM) và hiệu ứng (SFX), mở khóa và tự động khôi phục âm thanh khi chạm màn hình, chuyển tab hoặc đổi khu vực; tích hợp nhạc nền núi rừng 4 lớp (gió suối đại ngàn, pad ngũ cung D3–A3–E4, sáo trúc/đàn T’rưng ngẫu nhiên, cồng chiêng xa) đồng bộ thanh âm lượng và tự dịu lại khi bước vào Nhà Rông.',
    ],
  },
  {
    num: 11,
    title: 'Xuất toàn bộ yêu cầu & phản hồi thành file Word',
    userParagraphs: [
      'Tổng hợp tất cả câu lệnh, yêu cầu của tôi và phản hồi của bạn làm thành 1 file work',
    ],
    assistantParagraphs: [
      'Đã biên soạn tệp Word (.docx) hoàn chỉnh kèm hộp thoại tải trực tiếp không phụ thuộc mạng và nút sao chép giữ nguyên định dạng để dán thẳng vào Microsoft Word nếu trình duyệt/khung xem trước chặn tải tệp.',
    ],
  },
];

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildWordCompatibleHtml(): string {
  const sections = REPORT_TURNS.map((t) => {
    const userHtml = t.userParagraphs.map((p) => `<p style="margin:4px 0;">${escapeHtml(p)}</p>`).join('');
    const botHtml = t.assistantParagraphs.map((p) => `<p style="margin:4px 0;">${escapeHtml(p)}</p>`).join('');
    const noteHtml = t.note
      ? `<p style="margin:6px 0 0;font-size:11px;font-style:italic;color:#5e544c;">${escapeHtml(t.note)}</p>`
      : '';
    return `
      <h2 style="color:#3b2415;font-size:15pt;margin:18px 0 8px;">Lượt ${t.num} · ${escapeHtml(t.title)}</h2>
      <div style="background:#fdf6e9;border-left:4px solid #c68a2d;padding:10px 14px;margin-bottom:8px;">
        <p style="margin:0 0 4px;font-weight:bold;color:#8c580f;font-size:10.5pt;">YÊU CẦU CỦA NGƯỜI DÙNG</p>
        ${userHtml}
      </div>
      <div style="background:#f1f6f3;border-left:4px solid #2e5d46;padding:10px 14px;margin-bottom:12px;">
        <p style="margin:0 0 4px;font-weight:bold;color:#1f4633;font-size:10.5pt;">PHẢN HỒI / KẾT QUẢ THỰC HIỆN CỦA TRỢ LÝ</p>
        ${botHtml}
        ${noteHtml}
      </div>
    `;
  }).join('');

  return `
    <div style="font-family:Arial,sans-serif;color:#24201c;line-height:1.5;">
      <div style="background:#3b2415;color:#ffffff;padding:18px 22px;border-bottom:4px solid #d49b38;margin-bottom:16px;">
        <p style="margin:0;font-size:10pt;color:#f2c97d;font-weight:bold;">HỒ SƠ TỔNG HỢP HỘI THOẠI &amp; YÊU CẦU PHÁT TRIỂN</p>
        <h1 style="margin:6px 0 4px;font-size:22pt;color:#ffffff;">SẮC MÀU ĐẠI NGÀN</h1>
        <p style="margin:0;font-style:italic;color:#eedfc8;">Trò chơi 3D khám phá di sản văn hóa các dân tộc Tây Quảng Ngãi &amp; Nhà Rông</p>
      </div>
      ${sections}
    </div>
  `;
}

function buildPlainTextReport(): string {
  const lines = [
    'HỒ SƠ TỔNG HỢP YÊU CẦU & PHẢN HỒI — SẮC MÀU ĐẠI NGÀN',
    '====================================================',
    '',
  ];
  for (const t of REPORT_TURNS) {
    lines.push(`LƯỢT ${t.num}: ${t.title}`);
    lines.push('--- Yêu cầu của người dùng ---');
    lines.push(...t.userParagraphs);
    lines.push('--- Phản hồi / Kết quả thực hiện ---');
    lines.push(...t.assistantParagraphs);
    if (t.note) lines.push(`(${t.note})`);
    lines.push('');
  }
  return lines.join('\n');
}

interface ReportModalProps {
  onClose: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({ onClose }) => {
  const [copied, setCopied] = useState(false);

  const docxBlobUrl = useMemo(() => createReportDocxBlobUrl(), []);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(docxBlobUrl);
    };
  }, [docxBlobUrl]);

  const handleCopyForWord = async () => {
    soundManager.playClickSfx();
    const html = buildWordCompatibleHtml();
    const text = buildPlainTextReport();

    try {
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          }),
        ]);
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      // Legacy fallback for strict iframe permissions
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 3000);
      } catch {
        // ignore
      }
      textarea.remove();
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 select-text"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="animate-modal-rise flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-200/25 bg-[#1a130e] text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-gradient-to-r from-amber-950/70 to-[#1a130e] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <FileText className="h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <h2 id="report-modal-title" className="font-display text-lg font-semibold text-amber-50 sm:text-xl">
                Hồ sơ Tổng hợp Yêu cầu &amp; Phản hồi
              </h2>
              <p className="text-xs text-stone-400">
                11 lượt trao đổi · Tải trực tiếp .docx hoặc sao chép dán thẳng vào Word
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.playClickSfx();
              onClose();
            }}
            aria-label="Đóng"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-stone-200 transition-colors hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center gap-2.5 border-b border-white/10 bg-[#140e0a] px-5 py-3.5 sm:px-6">
          <a
            href={docxBlobUrl}
            download={REPORT_DOCX_FILENAME}
            onClick={() => soundManager.playClickSfx()}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-stone-950 shadow-md transition-colors hover:bg-amber-300"
          >
            <FileDown className="h-4 w-4 shrink-0" />
            <span>Tải file Word (.docx)</span>
          </a>

          <button
            type="button"
            onClick={() => void handleCopyForWord()}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-300/35 bg-amber-400/15 px-4 py-2.5 text-sm font-medium text-amber-200 transition-colors hover:bg-amber-400/25"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="text-emerald-300">Đã sao chép! Mở Word bấm Dán (Ctrl+V)</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0" />
                <span>Sao chép dán thẳng vào Word</span>
              </>
            )}
          </button>

          <p className="w-full text-xs text-stone-400">
            Mẹo: Nếu khung xem trước trên trình duyệt/điện thoại chặn tải file trực tiếp, bạn bấm{' '}
            <strong className="text-amber-200">“Sao chép dán thẳng vào Word”</strong> rồi mở Word dán (Ctrl+V) — vẫn giữ nguyên đầy đủ bảng và khung màu.
          </p>
        </div>

        {/* Full Readable Preview */}
        <div className="quiz-scroll min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain touch-pan-y px-5 py-4 text-sm leading-relaxed sm:px-6">
          {REPORT_TURNS.map((t) => (
            <div key={t.num} className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-4">
              <div className="font-semibold text-amber-200">
                Lượt {t.num} · {t.title}
              </div>

              <div className="rounded-lg border-l-4 border-amber-400 bg-amber-950/35 px-3.5 py-2.5">
                <div className="mb-1 text-[11px] font-bold tracking-wide text-amber-300 uppercase">
                  Yêu cầu của người dùng
                </div>
                {t.userParagraphs.map((p, idx) => (
                  <p key={idx} className="mt-1 text-stone-100 first:mt-0">
                    {p}
                  </p>
                ))}
              </div>

              <div className="rounded-lg border-l-4 border-emerald-500 bg-emerald-950/30 px-3.5 py-2.5">
                <div className="mb-1 text-[11px] font-bold tracking-wide text-emerald-300 uppercase">
                  Phản hồi / Kết quả thực hiện
                </div>
                {t.assistantParagraphs.map((p, idx) => (
                  <p key={idx} className="mt-1 text-stone-200 first:mt-0">
                    {p}
                  </p>
                ))}
                {t.note && (
                  <p className="mt-1.5 text-xs italic text-stone-400">
                    {t.note}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
