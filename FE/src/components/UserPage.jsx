import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import PlotCamera from "./PlotCamera.jsx";
import { useSearchParams } from "react-router-dom";
import {
  createRental,
  confirmRentalPayment,
  getRentalPaymentInfo,
  createServiceRequest,
  getCrops,
  getJournalsByRental,
  getAvailablePlots,
  getServiceTypes,
  getUserRentals,
  getUserPayments,
  getRentalDetail,
  getUserServiceRequests,
  getUserComplaints,
  submitComplaint,
  resolveImageUrl,
  updateCurrentUser,
  changeCurrentPassword,
  getUserHarvestDeliveries,
  chooseHarvestDelivery,
  extendRental,
  chooseNewCrop,
  cancelRental,
} from "../api.js";
import AccountMenu from "./AccountMenu.jsx";
import ProfilePanel from "./ProfilePanel.jsx";
import { notify } from "./toast.js";
import { COMPLAINT_CATEGORIES, OTHER_COMPLAINT_OPTION } from "../data/complaintCategories.js";
import { vietnamProvinces } from "../data/vietnamAddress.js";
import ImageLightbox from "./ImageLightbox.jsx";
import FarmWeatherWidget from "./FarmWeatherWidget.jsx";
import SafeImage from "./SafeImage.jsx";
import { RequestImages, RequestImagePicker } from "./RequestImages.jsx";
import { plotBackground } from "../api.js";

const formatMoney = (value) =>
  `${new Intl.NumberFormat("vi-VN").format(value)}đ`;
const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString("vi-VN") : "Chưa cập nhật";
const daysRemaining = (value) =>
  Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / 86400000));
const paymentSecondsLeft = (rental, now) => {
  const createdAt = new Date(rental.ngay_tao || rental.created_at || rental.createdAt).getTime();
  if (!Number.isFinite(createdAt)) return null;
  return Math.max(0, Math.ceil((createdAt + 30 * 60 * 1000 - now) / 1000));
};
const formatCountdown = (seconds) => {
  if (seconds === null) return "Chờ thanh toán";
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};
const requestStatus = {
  cho_tiep_nhan: "Chờ tiếp nhận",
  da_tiep_nhan: "Đã tiếp nhận",
  dang_thuc_hien: "Đang xử lý",
  hoan_thanh: "Đã hoàn thành",
  tu_choi: "Từ chối",
};
const contractStatusLabels = {
  cho_thanh_toan: "Chờ thanh toán",
  hieu_luc: "Đang thuê",
  da_ket_thuc: "Đã kết thúc",
  da_huy: "Đã hủy",
};
const paymentStatusLabels = {
  cho_thanh_toan: "Chờ thanh toán",
  da_thanh_toan: "Đã thanh toán",
  da_huy: "Đã hủy",
  hoan_tien: "Hoàn tiền",
};
// Nguồn sự thật cho trạng thái sau thu hoạch là trang_thai_canh_tac === "da_thu_hoach" hoặc trang_thai_hop_dong === "da_ket_thuc" (do BE trả về sau khi bàn giao)
function rentalStatusLabel(rental) {
  if (rental.trang_thai_hop_dong === 'da_huy') return 'Đã hủy';
  if (rental.trang_thai_canh_tac === 'cho_chon_cay_moi') return 'Đã giao nhận · Chờ chọn vụ mới';
  if (
    rental.trang_thai_canh_tac === "da_thu_hoach" ||
    rental.trang_thai_hop_dong === "da_ket_thuc"
  ) {
    return "Đã hoàn tất thu hoạch";
  }
  return contractStatusLabels[rental.trang_thai_hop_dong] || rental.trang_thai_hop_dong;
}

function rentalFlowSteps(rental, deliveries) {
  const cultivation = rental.trang_thai_canh_tac;
  const delivery = ['cho_gieo_trong', 'dang_canh_tac'].includes(cultivation) ? null
    : deliveries.find((item) => String(item.ma_hop_dong) === String(rental.ma_hop_dong));
  const isCancelled = rental.trang_thai_hop_dong === "da_huy";
  const isPaid = rental.trang_thai_thanh_toan === "da_thanh_toan" && !isCancelled;
  const isHarvestReady = cultivation === "san_sang_thu_hoach" || Boolean(delivery);
  const isFinished = cultivation === "da_thu_hoach" || rental.trang_thai_hop_dong === "da_ket_thuc" || delivery?.trang_thai === "da_ban_giao_van_chuyen";
  const deliveryInProgress = delivery && !["cho_khach_chon", "da_ban_giao", "da_ban_giao_van_chuyen", "hoan_thanh"].includes(delivery.trang_thai);

  return [
    { label: "Thanh toán", state: isCancelled ? "cancelled" : isPaid ? "done" : "active" },
    { label: "Canh tác", state: isCancelled ? "cancelled" : isHarvestReady || isFinished ? "done" : isPaid ? "active" : "pending" },
    { label: "Thu hoạch", state: isCancelled ? "cancelled" : isFinished ? "done" : isHarvestReady ? "active" : "pending" },
    { label: "Giao nhận", state: isCancelled ? "cancelled" : isFinished || delivery?.trang_thai === "da_ban_giao" ? "done" : deliveryInProgress ? "active" : "pending" },
  ];
}

function journalImages(item) {
  const raw = item?.danh_sach_hinh_anh ?? item?.hinh_anh ?? "[]";

  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
      if (typeof parsed === "string" && parsed.trim()) return [parsed];
    } catch {
      // raw may be a single URL or comma-separated list
      if (trimmed.startsWith("http") || trimmed.startsWith("/") || trimmed.startsWith("data:")) {
        return [trimmed];
      }
      return trimmed
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    }
    return [trimmed];
  }

  if (typeof raw === "object" && raw !== null) {
    return Object.values(raw).filter(Boolean);
  }

  return [];
}

function UserPage({ user, token, onLogout }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const openReadyHarvest = useEffectEvent(() => {
    if (!searchParams.get('tab')) setSearchParams(new URLSearchParams('tab=harvest'));
  });
  const [rentals, setRentals] = useState([]);
  const [payments, setPayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [paymentsError, setPaymentsError] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [availablePlots, setAvailablePlots] = useState([]);
  const [crops, setCrops] = useState([]);
  const [serviceTypes, setServiceTypes] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [journals, setJournals] = useState([]);
  const [selectedJournalRental, setSelectedJournalRental] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const activeTab = searchParams.get("tab") || "gardens";
  const [filters, setFilters] = useState({
    search: "",
    soil: "Tất cả loại đất",
    maxPrice: "Tất cả mức giá",
  });
  const [selectedPlot, setSelectedPlot] = useState(null);
  const [booking, setBooking] = useState({
    duration: "3",
    crop: "",
    payment: "Chuyển khoản",
  });
  const [bookingStep, setBookingStep] = useState("details");
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [activePaymentModal, setActivePaymentModal] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [rentalDetail, setRentalDetail] = useState(null);
  const [notice, setNotice] = useState("");
  const [supportSent, setSupportSent] = useState(false);
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportImages, setSupportImages] = useState([]);
  const [supportUploading, setSupportUploading] = useState(false);
  const [complaintImages, setComplaintImages] = useState([]);
  const [complaintUploading, setComplaintUploading] = useState(false);
  const [complaintSubmitting, setComplaintSubmitting] = useState(false);
  const [harvestDeliveries, setHarvestDeliveries] = useState([]);
  const [selectedCareRental, setSelectedCareRental] = useState("");
  const [selectedHarvestRental, setSelectedHarvestRental] = useState("");
  const [shippingMethod, setShippingMethod] = useState("");
  const [harvestProvince, setHarvestProvince] = useState("");
  const [harvestDistrict, setHarvestDistrict] = useState("");
  const [harvestForm, setHarvestForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    address: "",
    note: "",
  });
  const [harvestSubmitting, setHarvestSubmitting] = useState(false);
  const harvestDistricts = useMemo(
    () =>
      vietnamProvinces.find((province) => province.name === harvestProvince)
        ?.districts || [],
    [harvestProvince],
  );
  const [complaintForm, setComplaintForm] = useState({
    ma_hop_dong: "",
    ma_o_dat: "",
    category: "",
    tieu_de: "",
    mo_ta_chi_tiet: "",
  });
  const [activeExtendModal, setActiveExtendModal] = useState(null);
  const [extendMonths, setExtendMonths] = useState(1);
  const [extendSubmitting, setExtendSubmitting] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [activeNewCropModal, setActiveNewCropModal] = useState(null);
  const [newCropSelectedId, setNewCropSelectedId] = useState("");
  const [newCropNote, setNewCropNote] = useState("");
  const [newCropSubmitting, setNewCropSubmitting] = useState(false);

  const selectTab = (tab) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (tab === "gardens") next.delete("tab");
      else next.set("tab", tab);
      return next;
    });
  };

  const setActiveTab = selectTab;

  useEffect(() => {
    Promise.all([
      getUserRentals(user.id, token),
      getAvailablePlots(token),
      getCrops(),
      getServiceTypes(),
      getUserServiceRequests(user.id, token),
      getUserComplaints(user.id, token),
      getUserHarvestDeliveries(token),
    ])
      .then(
        async ([
          nextRentals,
          nextPlots,
          nextCrops,
          nextServiceTypes,
          nextServiceRequests,
          nextComplaints,
          nextHarvestDeliveries,
        ]) => {
          setRentals(nextRentals);
          const assignedRentals = nextRentals.filter(
            (rental) => rental.trang_thai_phan_cong === "da_chap_nhan",
          );
          setSelectedCareRental(
            String(assignedRentals[0]?.ma_hop_dong || ""),
          );
          setSelectedJournalRental(
            String(assignedRentals[0]?.ma_hop_dong || ""),
          );
          const readyRental = nextRentals.find(
            (rental) => rental.trang_thai_canh_tac === "san_sang_thu_hoach",
          );
          setSelectedHarvestRental(
            String(readyRental?.ma_hop_dong || nextRentals[0]?.ma_hop_dong || ""),
          );
          setAvailablePlots(nextPlots);
          setCrops(nextCrops);
          setServiceTypes(nextServiceTypes);
          setServiceRequests(nextServiceRequests);
          setComplaints(nextComplaints);
          setHarvestDeliveries(nextHarvestDeliveries);
          const readyDelivery = nextHarvestDeliveries.find((item) => item.trang_thai === "cho_khach_chon");
          if (readyDelivery) {
            setSelectedHarvestRental(String(readyDelivery.ma_hop_dong));
            setHarvestForm((current) => ({
              ...current,
              name: current.name || user.name || "",
              phone: current.phone || user.phone || "",
            }));
            openReadyHarvest();
          }
          const grouped = await Promise.all(
            nextRentals.map((rental) =>
              getJournalsByRental(rental.ma_hop_dong, token).catch(() => []),
            ),
          );
          setJournals(
            grouped
              .flat()
              .sort(
                (a, b) =>
                  new Date(b.ngay_ghi_nhat_ky || b.ngay_tao) -
                  new Date(a.ngay_ghi_nhat_ky || a.ngay_tao),
              ),
          );
        },
      )
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [user.id, user.name, user.phone, token]);

  const loadPayments = useCallback(async () => {
    try {
      setPayments(await getUserPayments(token));
      setPaymentsError("");
    } catch (paymentError) {
      setPaymentsError(paymentError.message || "Không thể tải lịch sử giao dịch");
    } finally {
      setPaymentsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) return loadPayments(); });
    return () => { active = false; };
  }, [loadPayments]);

  const filteredPlots = useMemo(
    () =>
      availablePlots.filter((plot) => {
        const search = filters.search.trim().toLowerCase();
        return (
          (!search ||
            `${plot.id} ${plot.code || ''} ${plot.name || ''} ${plot.location} ${plot.soil}`
              .toLowerCase()
              .includes(search)) &&
          (filters.soil === "Tất cả loại đất" || plot.soil === filters.soil) &&
          (filters.maxPrice === "Tất cả mức giá" ||
            plot.price <= Number(filters.maxPrice))
        );
      }),
    [availablePlots, filters],
  );
  const visiblePayments = useMemo(
    () => paymentFilter === "all" ? payments : payments.filter((payment) => payment.status === paymentFilter),
    [payments, paymentFilter],
  );
  const tabs = [
    ["gardens", "Khu vườn của tôi"],
    ["find", "Tìm & lọc ô đất"],
    ["journal", "Nhật ký canh tác"],
    ["live", "Camera trực tiếp"],
    ["support", "Yêu cầu chăm sóc"],
    ["harvest", "Quản lý thu hoạch"],
    ["payments", "Lịch sử giao dịch"],
  ];
  const showNotice = (message) => {
    setNotice(message);
    notify(message);
    window.setTimeout(() => setNotice(""), 3500);
  };
  const openBooking = (plot) => {
    setSelectedPlot(plot);
    setBookingStep("details");
    setBooking({
      duration: "3",
      crop: crops[0] ? String(crops[0].ma_cay_trong) : "",
      payment: "Chuyển khoản",
    });
  };
  const closeBooking = () => {
    setSelectedPlot(null);
    setBookingStep("details");
  };
  const continueToPayment = (event) => {
    event.preventDefault();
    const selectedCropObj = crops.find(
      (crop) => String(crop.ma_cay_trong) === String(booking.crop),
    );
    const rentalDays = Number(booking.duration) * 30;
    if (selectedCropObj && selectedCropObj.thoi_gian_sinh_truong_ngay > rentalDays) {
      const minMonths = Math.ceil(selectedCropObj.thoi_gian_sinh_truong_ngay / 30);
      notify(
        `Cây "${selectedCropObj.ten_cay_trong}" cần ${selectedCropObj.thoi_gian_sinh_truong_ngay} ngày để phát triển. Bạn cần thuê tối thiểu ${minMonths} tháng!`,
        "error"
      );
      return;
    }
    setBookingStep("payment");
  };

  const handleExtendSubmit = async (event) => {
    event.preventDefault();
    if (!activeExtendModal) return;
    setExtendSubmitting(true);
    try {
      const response = await extendRental(
        activeExtendModal.ma_hop_dong,
        { so_thang_gia_han: extendMonths },
        token
      );
      if (response.success) {
        notify(response.message || "Đã tạo yêu cầu gia hạn.");
        showNotice(
          `Yêu cầu gia hạn hợp đồng ${activeExtendModal.so_hop_dong} đã được tạo. Thời hạn thuê chỉ được cập nhật sau khi thanh toán.`
        );
        const contractInfo = activeExtendModal;
        setActiveExtendModal(null);
        setRentals(await getUserRentals(user.id, token));
        if (response.data?.payment_info) {
          setActivePaymentModal({
            ma_hop_dong: contractInfo.ma_hop_dong,
            so_hop_dong: `${contractInfo.so_hop_dong} (Gia hạn)`,
            tong_tien: response.data.chi_phi_gia_han,
            extension_payment_id: response.data.extension_payment_id,
            payment_type: "extension",
            payment_info: response.data.payment_info,
            qr_code_url: response.data.qr_code_url,
          });
        }
      } else {
        notify(response.message || "Không thể gia hạn hợp đồng", "error");
      }
    } catch (err) {
      notify(err.message || "Lỗi khi gia hạn hợp đồng", "error");
    } finally {
      setExtendSubmitting(false);
    }
  };

  const handleChooseNewCropSubmit = async (event) => {
    event.preventDefault();
    if (!activeNewCropModal || !newCropSelectedId) {
      notify("Vui lòng chọn loại giống cây trồng", "error");
      return;
    }
    setNewCropSubmitting(true);
    try {
      const response = await chooseNewCrop(
        activeNewCropModal.ma_hop_dong,
        {
          ma_cay_trong: Number(newCropSelectedId),
          yeu_cau_dac_biet: newCropNote,
        },
        token
      );
      if (response.success) {
        notify(response.message || "Khởi tạo vụ mùa mới thành công!");
        showNotice(
          `Đã khởi tạo vụ mùa mới trên ô đất ${activeNewCropModal.so_hieu_o} với giống cây ${response.data?.ten_cay_trong}. Nông dân sẽ sớm bắt đầu gieo trồng!`
        );
        setActiveNewCropModal(null);
        setRentals(await getUserRentals(user.id, token));
      } else {
        notify(response.message || "Không thể khởi tạo vụ mùa mới", "error");
      }
    } catch (err) {
      notify(err.message || "Lỗi khi khởi tạo vụ mùa mới", "error");
    } finally {
      setNewCropSubmitting(false);
    }
  };
  const submitBooking = async (event) => {
    event.preventDefault();
    setError("");
    setBookingSubmitting(true);
    try {
      const response = await createRental(
        {
          ma_nguoi_dung: user.id,
          ma_o_dat: selectedPlot.id,
          ma_cay_trong: booking.crop || null,
          thoi_han_thang: Number(booking.duration),
        },
        token,
      );
      const createdData = response?.data || response;
      setRentals(await getUserRentals(user.id, token));
      setAvailablePlots((plots) =>
        plots.filter((plot) => plot.id !== selectedPlot.id),
      );
      closeBooking();
      setActivePaymentModal(createdData);
      showNotice(
        `Đã tạo hợp đồng thuê ô ${selectedPlot.code}! Vui lòng quét mã VietQR để hoàn tất thanh toán.`,
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBookingSubmitting(false);
    }
  };

  const openRentalPayment = async (rental) => {
    setError("");
    try {
      const paymentData = await getRentalPaymentInfo(rental.ma_hop_dong, token);
      setActivePaymentModal(paymentData);
    } catch (err) {
      setError(err.message || "Không thể tải thông tin thanh toán");
      notify(err.message || "Không thể tải thông tin thanh toán", "error");
    }
  };

  const handleConfirmPayment = async (rentalId) => {
    if (paymentSubmitting) return;
    setError("");
    setPaymentSubmitting(true);
    try {
      const isExtension = Boolean(activePaymentModal?.extension_payment_id);
      await confirmRentalPayment(
        rentalId,
        token,
        isExtension ? { extension_payment_id: activePaymentModal.extension_payment_id } : {},
      );
      setRentals(await getUserRentals(user.id, token));
      setActivePaymentModal(null);
      showNotice(isExtension ? "Thanh toán gia hạn thành công! Thời hạn thuê đã được cập nhật." : "Thanh toán thành công! Hợp đồng thuê đất đã được kích hoạt hiệu lực.");
      selectTab("gardens");
    } catch (err) {
      setError(err.message || "Lỗi khi xác nhận thanh toán");
      notify(err.message || "Lỗi khi xác nhận thanh toán", "error");
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const handleCancelRental = async (rentalId) => {
    setCancelSubmitting(true);
    try {
      await cancelRental(rentalId, token);
      setRentals(await getUserRentals(user.id, token));
      try {
        setAvailablePlots(await getAvailablePlots(token));
      } catch {}
      setActivePaymentModal(null);
      setCancelTarget(null);
      showNotice("Đã hủy đơn đặt thuê và giải phóng ô đất thành công.");
      notify("Đã hủy đơn đặt thuê và giải phóng ô đất thành công!");
    } catch (err) {
      setError(err.message || "Lỗi khi hủy đơn thuê đất");
      notify(err.message || "Lỗi khi hủy đơn thuê đất", "error");
    } finally {
      setCancelSubmitting(false);
    }
  };
  const submitSupport = async (event) => {
    event.preventDefault();
    if (supportUploading || supportSubmitting) return;
    const formElement = event.currentTarget;
    setError("");
    setSupportSubmitting(true);
    const form = new FormData(formElement);
    const rental = rentals.find(
      (item) => String(item.ma_hop_dong) === String(selectedCareRental),
    );
    try {
      if (!rental)
        throw new Error("Bạn cần có hợp đồng trước khi gửi yêu cầu chăm sóc");
      await createServiceRequest(
        {
          ma_hop_dong: rental.ma_hop_dong,
          ma_khach_hang: user.id,
          ma_loai_dich_vu: Number(form.get("serviceType")),
          ngay_yeu_cau_thuc_hien: form.get("schedule"),
          ghi_chu_cua_khach: form.get("note"),
          hinh_anh_dinh_kem: supportImages,
        },
        token,
      );
      setServiceRequests(await getUserServiceRequests(user.id, token));
      setSupportSent(true);
      setSupportImages([]);
      setSelectedCareRental("");
      formElement.reset();
      showNotice("Đã gửi yêu cầu chăm sóc tới đội ngũ PlotFarm.");
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message || "Không thể gửi yêu cầu chăm sóc", "error");
    } finally {
      setSupportSubmitting(false);
    }
  };
  const openRentalDetail = async (rental) => {
    try {
      setRentalDetail(await getRentalDetail(rental.ma_hop_dong, token));
    } catch (detailError) {
      setError(detailError.message || "Không thể tải chi tiết hợp đồng");
      notify(detailError.message || "Không thể tải chi tiết hợp đồng", "error");
    }
  };

  const handleComplaintSubmit = async (event) => {
    event.preventDefault();
    if (complaintUploading || complaintSubmitting) return;
    setComplaintSubmitting(true);
    setError("");
    try {
      if (!complaintForm.ma_hop_dong || !complaintForm.tieu_de || !complaintForm.mo_ta_chi_tiet) {
        throw new Error("Vui lòng điền đầy đủ thông tin khiếu nại");
      }

      await submitComplaint({
        ma_hop_dong: Number(complaintForm.ma_hop_dong),
        ma_o_dat: complaintForm.ma_o_dat ? Number(complaintForm.ma_o_dat) : null,
        tieu_de: complaintForm.tieu_de,
        mo_ta_chi_tiet: complaintForm.mo_ta_chi_tiet,
        hinh_anh_dinh_kem: complaintImages,
      }, token);

      setComplaints(await getUserComplaints(user.id, token));
      setComplaintImages([]);
      setComplaintForm({
        ma_hop_dong: "",
        ma_o_dat: "",
        category: "",
        tieu_de: "",
        mo_ta_chi_tiet: "",
      });
      showNotice("Đã gửi khiếu nại tới Admin. Chúng tôi sẽ xử lý sớm.");
    } catch (requestError) {
      setError(requestError.message);
    }
    finally { setComplaintSubmitting(false); }
  };

  const paymentModal = activePaymentModal && (
    <div className="booking-backdrop">
      <div
        className="booking-modal"
        style={{
          width: "min(100%, 500px)",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "30px 25px",
          textAlign: "center",
        }}
      >
        <button
          type="button"
          className="modal-close"
          onClick={() => setActivePaymentModal(null)}
        >
          ×
        </button>
        <p className="eyebrow" style={{ color: "#2b8a3e", marginBottom: "4px" }}>
          THANH TOÁN VIETQR NAPAS 24/7
        </p>
        <h2 style={{ fontSize: "24px", marginBottom: "6px" }}>Mã QR Thanh Toán Đơn Thuê</h2>
        <p style={{ margin: "0 0 14px", color: "#526658", fontSize: "13px" }}>
          Hợp đồng: <strong>{activePaymentModal.so_hop_dong}</strong>
          {activePaymentModal.so_hieu_o ? ` · Ô đất: ${activePaymentModal.so_hieu_o}` : ""}
        </p>

        <div style={{ display: "flex", justifyContent: "center", margin: "10px 0 16px" }}>
          <SafeImage
            fallbackText="Không tải được mã QR. Vui lòng đóng và mở lại thông tin thanh toán."
            src={activePaymentModal.qr_code_url || activePaymentModal.payment_info?.qr_code_url}
            alt="VietQR Code"
            style={{
              maxWidth: "280px",
              width: "100%",
              height: "auto",
              borderRadius: "12px",
              boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
              border: "1px solid #dfe1da",
              background: "#fff",
            }}
          />
        </div>

        <div className="booking-summary" style={{ textAlign: "left", marginBottom: "14px" }}>
          <div>
            <span>Ngân hàng</span>
            <strong>{activePaymentModal.bank_info?.bank_name || activePaymentModal.payment_info?.bank_name || "MBBank (Quân Đội)"}</strong>
          </div>
          <div>
            <span>Số tài khoản</span>
            <strong style={{ color: "#173525", fontSize: "14px", letterSpacing: "1px" }}>
              {activePaymentModal.bank_info?.account_no || activePaymentModal.payment_info?.account_no || "0905123456"}
            </strong>
          </div>
          <div>
            <span>Tên tài khoản</span>
            <strong>{activePaymentModal.bank_info?.account_name || activePaymentModal.payment_info?.account_name || "PLOTFARM VIETNAM"}</strong>
          </div>
          <div>
            <span>Số tiền thanh toán</span>
            <strong style={{ color: "#c98b3c", fontSize: "16px" }}>
              {formatMoney(activePaymentModal.tong_tien || activePaymentModal.payment_info?.amount || activePaymentModal.tongTien || 0)}
            </strong>
          </div>
          <div>
            <span>Nội dung chuyển khoản</span>
            <strong style={{ color: "#173525", background: "#e2e9df", padding: "3px 8px", borderRadius: "4px" }}>
              {activePaymentModal.transfer_content || activePaymentModal.payment_info?.transfer_content || `PFTHUE ${activePaymentModal.so_hop_dong}`}
            </strong>
          </div>
        </div>

        <p className="payment-note" style={{ textAlign: "left", marginBottom: "14px" }}>
          {activePaymentModal.payment_info?.confirmation_mode === 'manual'
            ? 'Thanh toán cần được quản trị viên kiểm tra và xác nhận. Hợp đồng chỉ kích hoạt sau khi đối soát.'
            : <>Mở ứng dụng ngân hàng hoặc ví điện tử bất kỳ, chọn <strong>Quét mã QR</strong> để chuyển tiền. Sau khi thanh toán, bấm xác nhận bên dưới để hệ thống kích hoạt hợp đồng ngay lập tức.</>}
        </p>
        <p className="payment-demo-note">
          {activePaymentModal.payment_info?.confirmation_mode === 'manual'
            ? 'Nếu đã chuyển khoản, vui lòng chờ nông trại đối soát hoặc liên hệ hỗ trợ. Không cần tự xác nhận.'
            : 'Môi trường demo: nút xác nhận bên dưới mô phỏng phản hồi từ ngân hàng. Không dùng để xác minh giao dịch thật.'}
        </p>

        {error && <p className="dashboard-error" role="alert">{error}</p>}
        <div className="booking-actions" style={{ marginTop: "10px", display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "space-between" }}>
          {!activePaymentModal.extension_payment_id && <button
            type="button"
            className="outline-button"
            style={{ color: "#d9534f", borderColor: "#d9534f" }}
            disabled={paymentSubmitting || cancelSubmitting}
            onClick={() => setCancelTarget({
              id: activePaymentModal.ma_hop_dong || activePaymentModal.id,
              code: activePaymentModal.so_hop_dong,
              plot: activePaymentModal.so_hieu_o,
            })}
          >
            ✕ Hủy đơn đặt
          </button>}
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              className="outline-button"
              onClick={() => setActivePaymentModal(null)}
            >
              Đóng / Để sau
            </button>
            {activePaymentModal.payment_info?.confirmation_mode !== 'manual' && <button
              type="button"
              className="primary-button booking-submit"
              disabled={paymentSubmitting}
              onClick={() => handleConfirmPayment(activePaymentModal.ma_hop_dong || activePaymentModal.id)}
            >
              {paymentSubmitting ? "Đang xử lý..." : "Xác nhận thanh toán (demo) ✓"}
            </button>}
          </div>
        </div>
      </div>
    </div>
  );

  const cancelModal = cancelTarget && (
    <div className="booking-backdrop" onClick={() => !cancelSubmitting && setCancelTarget(null)}>
      <div className="booking-modal cancel-rental-modal" onClick={(event) => event.stopPropagation()}>
        <div className="cancel-rental-icon" aria-hidden="true">!</div>
        <p className="eyebrow">XÁC NHẬN HỦY ĐƠN</p>
        <h2>Hủy đơn đặt thuê?</h2>
        <p>
          Hợp đồng <strong>{cancelTarget.code || `#${cancelTarget.id}`}</strong>
          {cancelTarget.plot ? ` · Ô đất ${cancelTarget.plot}` : ""} chưa thanh toán sẽ bị hủy và ô đất được mở lại cho khách khác.
        </p>
        <p className="cancel-rental-warning">Thao tác này không thể hoàn tác.</p>
        <div className="booking-actions cancel-rental-actions">
          <button type="button" className="outline-button" disabled={cancelSubmitting} onClick={() => setCancelTarget(null)}>
            Giữ đơn
          </button>
          <button type="button" className="danger-button" disabled={cancelSubmitting} onClick={() => handleCancelRental(cancelTarget.id)}>
            {cancelSubmitting ? "Đang hủy đơn..." : "Xác nhận hủy đơn"}
          </button>
        </div>
      </div>
    </div>
  );

  const rentalDetailModal = rentalDetail && (
    <div className="booking-backdrop" onClick={() => setRentalDetail(null)}>
      <div
        className="booking-modal"
        style={{ width: "min(100%, 640px)", maxHeight: "90vh", overflowY: "auto", padding: "0" }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close"
          onClick={() => setRentalDetail(null)}
        >
          ×
        </button>
        <div
          style={{
            height: "220px",
            backgroundImage: `linear-gradient(rgba(23,53,37,.15), rgba(23,53,37,.35)), ${plotBackground(rentalDetail.hinh_anh_o_dat)}`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        <div style={{ padding: "26px 30px 30px" }}>
          <p className="eyebrow" style={{ color: "#2b8a3e", marginBottom: "4px" }}>
            {rentalDetail.so_hieu_o}
            {rentalDetail.trang_thai_hop_dong === "hieu_luc" ? " · ĐANG THUÊ" : ` · ${rentalDetail.trang_thai_hop_dong}`}
          </p>
          <h2 style={{ fontSize: "26px", margin: "0 0 6px" }}>{rentalDetail.ten_o_dat}</h2>
          <p style={{ margin: "0 0 16px", color: "#526658", fontSize: "13px" }}>
            {rentalDetail.ten_nong_trai}
            {rentalDetail.quan_huyen ? ` · ${rentalDetail.quan_huyen}, ${rentalDetail.tinh_thanh}` : ""}
          </p>

          <div className="detail-facts" style={{ margin: "0 0 22px" }}>
            <div>
              <small>Diện tích</small>
              <strong>{rentalDetail.dien_tich_m2}m²</strong>
            </div>
            <div>
              <small>Loại đất</small>
              <strong>{rentalDetail.loai_dat}</strong>
            </div>
            <div>
              <small>Hệ thống tưới</small>
              <strong>{rentalDetail.he_thong_tuoi}</strong>
            </div>
            <div>
              <small>Ánh sáng</small>
              <strong>{rentalDetail.huong_anh_sang}</strong>
            </div>
            <div>
              <small>Giá thuê/tháng</small>
              <strong>{formatMoney(rentalDetail.gia_thue_thang)}</strong>
            </div>
          </div>

          <div className="booking-summary" style={{ marginBottom: "16px" }}>
            <div>
              <span>Hợp đồng</span>
              <strong>{rentalDetail.so_hop_dong}</strong>
            </div>
            <div>
              <span>Cây trồng</span>
              <strong>{rentalDetail.ten_cay_trong || "Chưa chọn cây trồng"}</strong>
            </div>
            <div>
              <span>Farmer phụ trách</span>
              <strong>
                {rentalDetail.ten_nong_dan || "Đang chờ phân công"}
                {rentalDetail.sdt_nong_dan ? ` · ${rentalDetail.sdt_nong_dan}` : ""}
              </strong>
            </div>
            <div>
              <span>Bắt đầu thuê</span>
              <strong>{formatDate(rentalDetail.ngay_bat_dau)}</strong>
            </div>
            <div>
              <span>Kết thúc thuê</span>
              <strong>{formatDate(rentalDetail.ngay_ket_thuc)}</strong>
            </div>
            <div>
              <span>Tổng tiền</span>
              <strong>{formatMoney(rentalDetail.tong_tien)}</strong>
            </div>
          </div>

          {Array.isArray(rentalDetail.paymentHistory) && (
            <div className="contract-payment-history">
              <p>Trạng thái & lịch sử thanh toán</p>
              {rentalDetail.paymentHistory.map((payment) => (
                <div key={payment.id}>
                  <span>
                    {payment.kind === "gia_han"
                      ? `Gia hạn ${payment.extensionMonths || 0} tháng`
                      : "Thanh toán thuê đất"}
                  </span>
                  <strong>{formatMoney(payment.amount)}</strong>
                  <small>
                    {payment.status === "da_thanh_toan" ? "Đã thanh toán" : "Chờ thanh toán"}
                    {` · ${formatDate(payment.paidAt || payment.createdAt)}`}
                  </small>
                </div>
              ))}
            </div>
          )}

          {rentalDetail.mo_ta_chi_tiet && (
            <div style={{ marginBottom: "16px" }}>
              <p style={{ margin: "0 0 6px", fontWeight: 700, fontSize: "13px", color: "#173525" }}>
                Mô tả ô đất
              </p>
              <p style={{ margin: 0, color: "#526658", fontSize: "13px", lineHeight: 1.6 }}>
                {rentalDetail.mo_ta_chi_tiet}
              </p>
            </div>
          )}

          {rentalDetail.yeu_cau_dac_biet && (
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 700, fontSize: "13px", color: "#173525" }}>
                Yêu cầu đặc biệt
              </p>
              <p style={{ margin: 0, color: "#526658", fontSize: "13px", lineHeight: 1.6 }}>
                {rentalDetail.yeu_cau_dac_biet}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const extendModal = activeExtendModal && (
    <div className="booking-backdrop" onClick={() => setActiveExtendModal(null)}>
      <div
        className="booking-modal"
        style={{ width: "min(100%, 540px)", maxHeight: "90vh", overflowY: "auto" }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close"
          onClick={() => setActiveExtendModal(null)}
        >
          ×
        </button>
        <p className="eyebrow" style={{ color: "#2b8a3e", marginBottom: "4px" }}>
          GIA HẠN THUÊ Ô {activeExtendModal.so_hieu_o}
        </p>
        <h2 style={{ fontSize: "22px", margin: "0 0 8px" }}>Gia hạn mùa vụ canh tác</h2>
        <p style={{ color: "#526658", fontSize: "14px", margin: "0 0 16px" }}>
          Ô đất: <b>{activeExtendModal.ten_o_dat}</b> · Hợp đồng: <b>{activeExtendModal.so_hop_dong}</b>
        </p>

        <div className="booking-summary" style={{ marginBottom: "16px" }}>
          <div>
            <span>Hạn kết thúc hiện tại</span>
            <strong>{formatDate(activeExtendModal.ngay_ket_thuc)}</strong>
          </div>
          <div>
            <span>Đơn giá thuê</span>
            <strong>{formatMoney(activeExtendModal.gia_thue_thang || 0)}/tháng</strong>
          </div>
        </div>

        <form onSubmit={handleExtendSubmit}>
          <label style={{ display: "block", marginBottom: "14px", fontWeight: "600", fontSize: "14px" }}>
            Chọn số tháng muốn gia hạn thêm:
            <select
              value={extendMonths}
              onChange={(e) => setExtendMonths(Number(e.target.value))}
              style={{
                width: "100%",
                marginTop: "6px",
                padding: "10px",
                borderRadius: "8px",
                border: "1px solid #c3d4c9",
                fontSize: "14px",
              }}
            >
              {[1, 2, 3, 6, 9, 12].map((m) => {
                const addedCost = (Number(activeExtendModal.gia_thue_thang) || 0) * m;
                return (
                  <option key={m} value={m}>
                    + {m} tháng · Chi phí: {formatMoney(addedCost)}
                  </option>
                );
              })}
            </select>
          </label>

          <div
            style={{
              backgroundColor: "#f0f7f3",
              padding: "14px",
              borderRadius: "8px",
              marginBottom: "20px",
              border: "1px solid #d2e7db",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
              <span style={{ color: "#526658", fontSize: "14px" }}>Chi phí gia hạn (+{extendMonths} tháng):</span>
              <strong style={{ color: "#2b8a3e", fontSize: "16px" }}>
                {formatMoney((Number(activeExtendModal.gia_thue_thang) || 0) * extendMonths)}
              </strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span style={{ color: "#526658" }}>Hạn kết thúc mới dự kiến:</span>
              <strong>
                {(() => {
                  const d = new Date(activeExtendModal.ngay_ket_thuc);
                  d.setMonth(d.getMonth() + extendMonths);
                  return formatDate(d);
                })()}
              </strong>
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              className="outline-button"
              style={{ flex: 1 }}
              onClick={() => setActiveExtendModal(null)}
            >
              Đóng
            </button>
            <button
              type="submit"
              className="primary-button"
              style={{ flex: 2 }}
              disabled={extendSubmitting}
            >
              {extendSubmitting ? "Đang xử lý..." : "Xác nhận gia hạn & Thanh toán VietQR →"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  const newCropModal = activeNewCropModal && (
    <div className="booking-backdrop" onClick={() => setActiveNewCropModal(null)}>
      <div
        className="booking-modal"
        style={{ width: "min(100%, 540px)", maxHeight: "90vh", overflowY: "auto" }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close"
          onClick={() => setActiveNewCropModal(null)}
        >
          ×
        </button>
        <p className="eyebrow" style={{ color: "#198754", marginBottom: "4px" }}>
          KHỞI TẠO VỤ MÙA MỚI · Ô {activeNewCropModal.so_hieu_o}
        </p>
        <h2 style={{ fontSize: "22px", margin: "0 0 8px" }}>Chọn cây trồng chu kỳ tiếp theo</h2>
        <p style={{ color: "#526658", fontSize: "14px", margin: "0 0 16px" }}>
          Ô đất: <b>{activeNewCropModal.ten_o_dat}</b> · Hạn thuê còn: <b>{daysRemaining(activeNewCropModal.ngay_ket_thuc)} ngày</b> (đến {formatDate(activeNewCropModal.ngay_ket_thuc)})
        </p>

        <form onSubmit={handleChooseNewCropSubmit}>
          <label style={{ display: "block", marginBottom: "14px", fontWeight: "600", fontSize: "14px" }}>
            Chọn giống cây trồng vụ này:
            <select
              value={newCropSelectedId}
              onChange={(e) => setNewCropSelectedId(e.target.value)}
              style={{
                width: "100%",
                marginTop: "6px",
                padding: "10px",
                borderRadius: "8px",
                border: "1px solid #c3d4c9",
                fontSize: "14px",
              }}
            >
              {crops.map((c) => (
                <option key={c.ma_cay_trong} value={c.ma_cay_trong}>
                  {c.ten_cay_trong} (Sinh trưởng: {c.thoi_gian_sinh_truong_ngay || 30} ngày · Giá giống: {formatMoney(c.gia_cay || 0)})
                </option>
              ))}
            </select>
          </label>

          {(() => {
            const selectedCropObj = crops.find((c) => String(c.ma_cay_trong) === String(newCropSelectedId)) || crops[0];
            const growthDays = selectedCropObj?.thoi_gian_sinh_truong_ngay || 30;
            const remainingDays = daysRemaining(activeNewCropModal.ngay_ket_thuc);
            const isExceeded = growthDays > remainingDays;

            return (
              <>
                {selectedCropObj && (
                  <div
                    style={{
                      display: "flex",
                      gap: "12px",
                      alignItems: "center",
                      backgroundColor: "#f7faf8",
                      padding: "12px",
                      borderRadius: "8px",
                      marginBottom: "14px",
                      border: "1px solid #e1ebe4",
                    }}
                  >
                    {selectedCropObj.hinh_anh_cay && (
                      <SafeImage
                        src={resolveImageUrl(selectedCropObj.hinh_anh_cay)}
                        alt={selectedCropObj.ten_cay_trong}
                        style={{ width: "50px", height: "50px", objectFit: "cover", borderRadius: "6px" }}
                      />
                    )}
                    <div style={{ flex: 1, fontSize: "13px" }}>
                      <b>{selectedCropObj.ten_cay_trong}</b>
                      <div style={{ color: "#526658" }}>
                        Thời gian sinh trưởng: <b>{growthDays} ngày</b> · Độ khó: {selectedCropObj.do_kho || "Dễ"}
                      </div>
                    </div>
                  </div>
                )}

                {isExceeded && (
                  <div
                    style={{
                      backgroundColor: "#fff3cd",
                      border: "1px solid #ffe69c",
                      color: "#664d03",
                      padding: "12px",
                      borderRadius: "8px",
                      marginBottom: "16px",
                      fontSize: "13px",
                      lineHeight: "1.5",
                    }}
                  >
                    ⚠️ <b>Thời gian sinh trưởng vượt quá hạn thuê còn lại:</b> Cây "{selectedCropObj?.ten_cay_trong}" cần {growthDays} ngày nhưng ô đất chỉ còn {remainingDays} ngày thuê. Bạn cần gia hạn thêm hợp đồng hoặc chọn cây ngắn ngày hơn!
                    <button
                      type="button"
                      style={{
                        display: "block",
                        marginTop: "8px",
                        background: "#856404",
                        color: "#fff",
                        border: "none",
                        padding: "6px 12px",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontWeight: "600",
                        fontSize: "12px",
                      }}
                      onClick={() => {
                        const targetRental = activeNewCropModal;
                        setActiveNewCropModal(null);
                        setActiveExtendModal(targetRental);
                        setExtendMonths(Math.ceil((growthDays - remainingDays) / 30));
                      }}
                    >
                      Gia hạn thêm hợp đồng ngay →
                    </button>
                  </div>
                )}

                <label style={{ display: "block", marginBottom: "16px", fontWeight: "600", fontSize: "14px" }}>
                  Ghi chú / Yêu cầu chăm sóc đặc biệt (tùy chọn):
                  <textarea
                    value={newCropNote}
                    onChange={(e) => setNewCropNote(e.target.value)}
                    placeholder="VD: Vụ này gieo hạt mật độ thưa, bón phân hữu cơ sinh học..."
                    rows={3}
                    style={{
                      width: "100%",
                      marginTop: "6px",
                      padding: "10px",
                      borderRadius: "8px",
                      border: "1px solid #c3d4c9",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </label>

                <div style={{ display: "flex", gap: "10px" }}>
                  <button
                    type="button"
                    className="outline-button"
                    style={{ flex: 1 }}
                    onClick={() => setActiveNewCropModal(null)}
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    className="primary-button"
                    style={{ flex: 2, backgroundColor: "#198754", borderColor: "#198754" }}
                    disabled={newCropSubmitting || isExceeded}
                  >
                    {newCropSubmitting ? "Đang xử lý..." : "🌱 Xác nhận trồng vụ này"}
                  </button>
                </div>
              </>
            );
          })()}
        </form>
      </div>
    </div>
  );

  const workspace = (content) => (
    <main className="dashboard-page user-dashboard">
      <header className="dashboard-header">
        <a className="brand" href="/">
          <span className="brand-mark">PF</span>
          <span>
            plot<span>farm</span>
          </span>
        </a>
        <nav className="workspace-nav" aria-label="Điều hướng khách hàng">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              className={activeTab === id ? "active" : ""}
              onClick={() => selectTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <AccountMenu
          user={user}
          roleLabel="Khách hàng PlotFarm"
          onProfile={() => selectTab("profile")}
          onNotificationNavigate={(link) => {
            const tab = new URLSearchParams((link || "").split("?")[1] || "").get("tab");
            if (tab) selectTab(tab);
          }}
          onLogout={onLogout}
        />
      </header>
      <section className="dashboard-shell">
        <p className="eyebrow">KHU VƯỜN CỦA BẠN</p>
        <h1>
          Chào mừng, <em>{user.name.split(" ").pop()}.</em>
        </h1>
        <p className="dashboard-lead">
          Theo dõi khu vườn và mọi cập nhật từ nông dân trong một nơi.
        </p>
        <nav className="user-tabs" aria-label="Điều hướng tài khoản">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              className={activeTab === id ? "active" : ""}
              onClick={() => selectTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        {notice && (
          <p className="dashboard-notice" role="status">
            {notice}
          </p>
        )}
        <FarmWeatherWidget />
        {content}
      </section>
      {paymentModal}
      {cancelModal}
      {rentalDetailModal}
      {extendModal}
      {newCropModal}
    </main>
  );

  if (activeTab === "gardens")
    return workspace(
      <>
        <div className="user-summary">
          <div>
            <span>Hợp đồng của tôi</span>
            <strong>{rentals.length}</strong>
          </div>
          <div>
            <span>Đang canh tác</span>
            <strong>
              {
                rentals.filter(
                  (item) => item.trang_thai_hop_dong === "hieu_luc",
                ).length
              }
            </strong>
          </div>
          <div>
            <span>Email tài khoản</span>
            <strong className="user-email">{user.email}</strong>
          </div>
        </div>
        <section className="dashboard-panel rental-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">MY PLOTS</p>
              <h2>Những ô đất đang thuê</h2>
            </div>
            <button
              className="dashboard-link-button"
              onClick={() => setActiveTab("find")}
            >
              Khám phá ô đất <span>→</span>
            </button>
          </div>
          {loading && <p className="loading-state">Đang tải khu vườn...</p>}
          {error && <p className="dashboard-error" role="alert">{error}</p>}
          {!loading && rentals.length === 0 && (
            <p className="empty-state">
              Bạn chưa có hợp đồng nào. Hãy chọn một ô đất cho mùa vụ đầu tiên.
            </p>
          )}
          <div className="my-plot-grid">
            {rentals.map((rental) => (
              <article className="my-plot-card" key={rental.ma_hop_dong}>
                <div
                  className="my-plot-image"
                  style={
                    {
                      backgroundImage: plotBackground(rental.hinh_anh_o_dat),
                    }
                  }
                >
                  <span>{rental.so_hieu_o}</span>
                </div>
                <div className="my-plot-body">
                  <p className="plot-status">
                    {rental.trang_thai_hop_dong === "da_huy" ? (
                      <span style={{ color: "#dc3545", fontWeight: "700" }}>Đã hủy</span>
                    ) : rental.trang_thai_thanh_toan === "cho_thanh_toan" ? (
                      <span style={{ color: "#c98b3c", fontWeight: "700" }}>Chờ thanh toán</span>
                    ) : rental.trang_thai_hop_dong === "da_ket_thuc" ? (
                      <span style={{ color: "#6c757d", fontWeight: "700" }}>Hợp đồng đã kết thúc</span>
                    ) : rental.trang_thai_canh_tac === "cho_chon_cay_moi" || (rental.trang_thai_canh_tac === "da_thu_hoach" && daysRemaining(rental.ngay_ket_thuc) > 0) ? (
                      <span style={{ color: "#0d6efd", fontWeight: "700" }}>🌾 Đã thu hoạch · Chờ vụ mới</span>
                    ) : rental.trang_thai_canh_tac === "da_thu_hoach" ? (
                      <span style={{ color: "#198754", fontWeight: "700" }}>Đã hoàn tất thu hoạch</span>
                    ) : (
                      rentalStatusLabel(rental)
                    )}
                  </p>
                  <h3>{rental.ten_o_dat}</h3>
                  <p>
                    {rental.ten_cay_trong || "Chưa chọn cây trồng"} · Farmer:{" "}
                    {rental.ten_nong_dan || "Đang chờ phân công"}
                  </p>
                  <div className="plot-date-row">
                    <span>Kết thúc thuê</span>
                    <strong>{formatDate(rental.ngay_ket_thuc)}</strong>
                  </div>
                  <div className="remaining-days">
                    <b>{daysRemaining(rental.ngay_ket_thuc)}</b>
                    <span>ngày còn lại</span>
                  </div>
                  {rental.trang_thai_thanh_toan === "cho_thanh_toan" && (
                    <div className="payment-countdown" role="status">
                      <span>Thanh toán giữ chỗ còn</span>
                      <strong>{formatCountdown(paymentSecondsLeft(rental, currentTime))}</strong>
                      {paymentSecondsLeft(rental, currentTime) === 0 && <small>Đơn đang chờ hệ thống giải phóng.</small>}
                    </div>
                  )}
                  <div className="rental-flow" aria-label="Tiến trình hợp đồng">
                    {rentalFlowSteps(rental, harvestDeliveries).map((step, index) => (
                      <div className={`rental-flow-step ${step.state}`} key={step.label}>
                        <span>{step.state === "done" ? "✓" : index + 1}</span>
                        <small>{step.label}</small>
                      </div>
                    ))}
                  </div>
                  <button
                    className="outline-button"
                    style={{ marginTop: "10px" }}
                    onClick={() => openRentalDetail(rental)}
                  >
                    Xem chi tiết ô đất →
                  </button>
                  {rental.trang_thai_hop_dong === "da_huy" ? (
                    <div style={{ marginTop: "10px", padding: "8px 10px", background: "#f8d7da", color: "#842029", borderRadius: "6px", fontSize: "12px", textAlign: "center", fontWeight: "500" }}>
                      Đơn thuê đã bị hủy · Ô đất đã được giải phóng
                    </div>
                  ) : rental.trang_thai_thanh_toan === "cho_thanh_toan" ? (
                    <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                      <button
                        className="primary-button"
                        style={{ flex: 1, backgroundColor: "#c98b3c", borderColor: "#c98b3c" }}
                        onClick={() => openRentalPayment(rental)}
                      >
                        Thanh toán VietQR →
                      </button>
                      <button
                        className="outline-button"
                        style={{ color: "#d9534f", borderColor: "#d9534f", padding: "0 14px", fontWeight: "600" }}
                        title="Hủy đơn đặt thuê đất này"
                        disabled={cancelSubmitting}
                        onClick={() => setCancelTarget({
                          id: rental.ma_hop_dong,
                          code: rental.so_hop_dong,
                          plot: rental.so_hieu_o,
                        })}
                      >
                        ✕ Hủy
                      </button>
                    </div>
                  ) : (
                    <>
                      {(rental.trang_thai_canh_tac === "cho_chon_cay_moi" || (rental.trang_thai_canh_tac === "da_thu_hoach" && daysRemaining(rental.ngay_ket_thuc) > 0)) && (
                        <button
                          className="primary-button"
                          style={{
                            marginTop: "8px",
                            width: "100%",
                            backgroundColor: "#198754",
                            borderColor: "#198754",
                            fontWeight: "700",
                          }}
                          onClick={() => {
                            setActiveNewCropModal(rental);
                            setNewCropSelectedId(crops[0]?.ma_cay_trong || "");
                            setNewCropNote("");
                          }}
                        >
                          🌱 Chọn cây trồng vụ mới →
                        </button>
                      )}
                      <button
                        className="outline-button"
                        style={{ marginTop: "8px" }}
                        onClick={() => {
                          setSelectedJournalRental(String(rental.ma_hop_dong));
                          setActiveTab("journal");
                        }}
                      >
                        Xem nhật ký canh tác →
                      </button>
                      {rental.trang_thai_hop_dong === "hieu_luc" && (
                        <button
                          className="outline-button"
                          style={{
                            marginTop: "8px",
                            width: "100%",
                            borderColor: "#2b8a3e",
                            color: "#2b8a3e",
                            fontWeight: "600",
                          }}
                          onClick={() => {
                            setActiveExtendModal(rental);
                            setExtendMonths(1);
                          }}
                        >
                          Gia hạn thuê đất →
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      </>,
    );

  if (activeTab === "journal") {
    const selectedJournals = journals.filter(
      (item) => String(item.ma_hop_dong) === String(selectedJournalRental),
    );
    const selectedRental = rentals.find(
      (rental) => String(rental.ma_hop_dong) === String(selectedJournalRental),
    );
    return workspace(
      <section className="dashboard-panel timeline-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">DIARY TIMELINE</p>
            <h2>Nhật ký canh tác</h2>
          </div>
          <div className="panel-heading-actions">
            <select
              value={selectedJournalRental}
              onChange={(event) => setSelectedJournalRental(event.target.value)}
              aria-label="Chọn ô đất xem nhật ký"
            >
              {rentals
                .filter(
                  (rental) =>
                    rental.trang_thai_phan_cong === "da_chap_nhan",
                )
                .map((rental) => (
                <option key={rental.ma_hop_dong} value={rental.ma_hop_dong}>
                  {rental.so_hieu_o} · {rental.ten_o_dat}
                </option>
                ))}
            </select>
            <span className="result-count">
              {selectedJournals.length} cập nhật
            </span>
          </div>
        </div>
        {selectedJournals.length === 0 ? (
          <p className="empty-state">
            Chưa có nhật ký từ nông dân cho ô{" "}
            {selectedRental?.so_hieu_o || "đất này"}.
          </p>
        ) : (
          <div className="diary-timeline">
            {selectedJournals.map((item) => {
              const images = journalImages(item);
              return (
                <article className="diary-card" key={item.ma_nhat_ky}>
                  <div className="timeline-dot" />
                  <div className="diary-date">
                    {formatDate(item.ngay_ghi_nhat_ky || item.ngay_tao)}
                  </div>
                  <div className="diary-content">
                    <div>
                      <p className="plot-status">
                        {item.so_hieu_o ||
                          selectedRental?.so_hieu_o ||
                          "Khu vườn của bạn"}{" "}
                        · {item.giai_doan_sinh_truong || "Canh tác"}
                      </p>
                      <h3>{item.tieu_de || item.cong_viec_da_lam}</h3>
                      <p className="diary-meta">
                        {item.ten_nong_dan || "Nông dân phụ trách"} ·{" "}
                        {item.thoi_tiet || "Đang cập nhật thời tiết"}
                      </p>
                      <p>
                        {item.noi_dung ||
                          item.ghi_chu_chi_tiet ||
                          "Chưa có ghi chú chi tiết."}
                      </p>
                      {item.loai_phan_bon_da_dung && (
                        <small>Phân bón: {item.loai_phan_bon_da_dung}</small>
                      )}
                    </div>
                    {images[0] && (
                      <SafeImage
                        className="image-previewable"
                        role="button"
                        tabIndex={0}
                        onClick={() => setPreviewImage({ src: resolveImageUrl(images[0]), alt: "Ảnh nhật ký" })}
                        onKeyDown={(event) => event.key === "Enter" && setPreviewImage({ src: resolveImageUrl(images[0]), alt: "Ảnh nhật ký" })}
                        src={resolveImageUrl(images[0])}
                        alt={`Nhật ký ${item.tieu_de || ""}`}
                      />
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>,
    );
  }

  if (activeTab === "support")
    return workspace(
      <div className="support-two-column">
        <section className="dashboard-panel support-history-panel">
          <div className="support-intro">
            <p className="eyebrow">YÊU CẦU CHĂM SÓC</p>
            <h2>Gửi yêu cầu và theo dõi xử lý</h2>
            <p>
              Yêu cầu được chuyển trực tiếp đến nông dân phụ trách ô đất của bạn.
            </p>
          </div>
          {!supportSent && (
            <form className="care-form" onSubmit={submitSupport}>
              <select
                name="rentalId"
                value={selectedCareRental}
                onChange={(event) => setSelectedCareRental(event.target.value)}
                required
              >
                <option value="">Chọn ô đất</option>
                {rentals
                  .filter((rental) => rental.trang_thai_hop_dong === "hieu_luc" && rental.trang_thai_canh_tac !== "da_thu_hoach")
                  .map((rental) => (
                  <option key={rental.ma_hop_dong} value={rental.ma_hop_dong}>
                    {rental.so_hieu_o} · {rental.ten_o_dat}
                  </option>
                ))}
              </select>
              <select name="serviceType" required>
                <option value="">Chọn loại hỗ trợ</option>
                {serviceTypes.map((service) => (
                  <option
                    key={service.ma_loai_dich_vu}
                    value={service.ma_loai_dich_vu}
                  >
                    {service.ten_dich_vu}
                  </option>
                ))}
              </select>
              <input
                name="schedule"
                type="date"
                required
                min={new Date().toISOString().split("T")[0]}
                aria-label="Ngày mong muốn thực hiện"
              />
              <textarea
                name="note"
                required
                placeholder="Mô tả tình trạng hoặc ghi chú cho nông dân"
              />
              <RequestImagePicker value={supportImages} onChange={setSupportImages} onBusyChange={setSupportUploading} token={token} disabled={supportSubmitting} label="Ảnh tình trạng ô đất" />
              <button className="primary-button" type="submit" disabled={supportSubmitting || supportUploading}>
                {supportSubmitting ? "Đang gửi..." : "Gửi yêu cầu"} <span>→</span>
              </button>
            </form>
          )}
          {supportSent && (
            <div className="support-submit-success" role="status">
              <div className="support-success-icon" aria-hidden="true">✓</div>
              <div>
                <strong>Yêu cầu đã được gửi thành công</strong>
                <p>Yêu cầu đã chuyển tới Farmer phụ trách. Bạn có thể theo dõi trạng thái ở lịch sử bên dưới.</p>
              </div>
              <button type="button" className="outline-button" onClick={() => setSupportSent(false)}>
                Gửi yêu cầu khác
              </button>
            </div>
          )}
          <div className="service-history">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">SERVICE REQUEST HISTORY</p>
                <h2>Lịch sử yêu cầu dịch vụ</h2>
              </div>
            </div>
            {serviceRequests.length === 0 ? (
              <p className="empty-state">Bạn chưa gửi yêu cầu chăm sóc nào.</p>
            ) : (
              serviceRequests.map((request) => (
                <article
                  className={`service-history-card status-${request.trang_thai_xu_ly}`}
                  key={request.ma_yeu_cau}
                >
                  <div className="request-heading">
                    <div>
                      <strong>
                        {request.so_hieu_o} · {request.ten_dich_vu}
                      </strong>
                      <p>
                        {formatDate(request.ngay_gui_yeu_cau)} · Nông dân:{" "}
                        {request.ten_nong_dan_xu_ly || "Chưa có"}
                      </p>
                    </div>
                    <span>
                      {requestStatus[request.trang_thai_xu_ly] || request.trang_thai_xu_ly}
                    </span>
                  </div>
                  {request.ghi_chu_cua_khach && <p>{request.ghi_chu_cua_khach}</p>}
                  <RequestImages images={request.hinh_anh_dinh_kem} />
                  {request.phan_hoi_cua_nha_vuon && (
                    <div className="farmer-reply">
                      <b>Phản hồi từ nông dân</b>
                      <p>{request.phan_hoi_cua_nha_vuon}</p>
                    </div>
                  )}
                  {request.hinh_anh_nghiem_thu && (
                    <SafeImage
                      className="service-reply-image image-previewable"
                      role="button"
                      tabIndex={0}
                      onClick={() => setPreviewImage({ src: resolveImageUrl(request.hinh_anh_nghiem_thu), alt: "Ảnh phản hồi yêu cầu" })}
                      onKeyDown={(event) => event.key === "Enter" && setPreviewImage({ src: resolveImageUrl(request.hinh_anh_nghiem_thu), alt: "Ảnh phản hồi yêu cầu" })}
                      src={resolveImageUrl(request.hinh_anh_nghiem_thu)}
                      alt="Ảnh phản hồi yêu cầu"
                    />
                  )}
                </article>
              ))
            )}
          </div>
        </section>

        <section className="dashboard-panel complaint-panel">
          <div className="support-intro">
            <p className="eyebrow">KHIẾU NẠI / TRÁNH CHẤP</p>
            <h2>Gửi vấn đề cần Admin can thiệp</h2>
            <p>
              Dùng khi có sự cố nghiêm trọng như camera mất kết nối, cây chết, hoặc tranh chấp hợp đồng.
            </p>
          </div>
          <form className="care-form" onSubmit={handleComplaintSubmit}>
            <select
              value={complaintForm.ma_hop_dong}
              onChange={(event) => {
                const selected = event.target.value;
                const rental = rentals.find((item) => String(item.ma_hop_dong) === String(selected));
                setComplaintForm((current) => ({
                  ...current,
                  ma_hop_dong: selected,
                  ma_o_dat: rental ? String(rental.ma_o_dat ?? '') : '',
                }));
              }}
              required
            >
              <option value="">Chọn hợp đồng liên quan</option>
              {rentals.map((rental) => (
                <option key={rental.ma_hop_dong} value={rental.ma_hop_dong}>
                  {rental.so_hieu_o} · {rental.ten_o_dat}
                </option>
              ))}
            </select>
            <select
              value={complaintForm.category}
              onChange={(event) => {
                const selected = event.target.value;
                const matched = COMPLAINT_CATEGORIES
                  .flatMap((group) => group.options)
                  .find((option) => option.value === selected);
                setComplaintForm((current) => ({
                  ...current,
                  category: selected,
                  tieu_de: matched ? matched.label : "",
                }));
              }}
              required
            >
              <option value="">Chọn loại vấn đề cần khiếu nại</option>
              {COMPLAINT_CATEGORIES.map((group) => (
                <optgroup key={group.groupLabel} label={group.groupLabel}>
                  {group.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value={OTHER_COMPLAINT_OPTION.value}>{OTHER_COMPLAINT_OPTION.label}</option>
            </select>
            {complaintForm.category === OTHER_COMPLAINT_OPTION.value && (
              <input
                type="text"
                value={complaintForm.tieu_de}
                onChange={(event) => setComplaintForm((current) => ({ ...current, tieu_de: event.target.value }))}
                placeholder="Nhập tiêu đề khiếu nại của bạn"
                required
              />
            )}
            <textarea
              value={complaintForm.mo_ta_chi_tiet}
              onChange={(event) => setComplaintForm((current) => ({ ...current, mo_ta_chi_tiet: event.target.value }))}
              placeholder="Mô tả chi tiết vấn đề cần Admin xử lý"
              rows="5"
              required
            />
            <RequestImagePicker value={complaintImages} onChange={setComplaintImages} onBusyChange={setComplaintUploading} token={token} disabled={complaintSubmitting} label="Ảnh minh chứng khiếu nại" />
            <button className="primary-button" type="submit" disabled={complaintSubmitting || complaintUploading}>
              {complaintSubmitting ? 'Đang gửi...' : 'Gửi khiếu nại'} <span>→</span>
            </button>
          </form>

          <div className="service-history">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">COMPLAINT HISTORY</p>
                <h2>Lịch sử khiếu nại</h2>
              </div>
            </div>
            {complaints.length === 0 ? (
              <p className="empty-state">Bạn chưa gửi khiếu nại nào.</p>
            ) : (
              complaints.map((item) => (
                <article key={item.ma_khieu_nai} className="service-history-card status-pending">
                  <div className="request-heading">
                    <div>
                      <strong>{item.tieu_de}</strong>
                      <p>{formatDate(item.ngay_gui)} · {item.so_hieu_o || 'Ô đất liên quan'}</p>
                    </div>
                    <span>
                      {item.trang_thai_khieu_nai === 'dang_tiep_nhan'
                        ? 'Đang tiếp nhận'
                        : item.trang_thai_khieu_nai === 'da_giai_quyet'
                          ? 'Đã giải quyết'
                          : 'Từ chối'}
                    </span>
                  </div>
                  <p>{item.mo_ta_chi_tiet}</p>
                  <RequestImages images={item.hinh_anh_dinh_kem} />
                  {item.phan_hoi_admin && (
                    <div className="farmer-reply">
                      <b>Phản hồi Admin</b>
                      <p>{item.phan_hoi_admin}</p>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </section>
      </div>,
    );

  return (
    <main className="dashboard-page user-dashboard">
      <header className="dashboard-header">
        <a className="brand" href="/">
          <span className="brand-mark">PF</span>
          <span>
            plot<span>farm</span>
          </span>
        </a>
        <nav className="workspace-nav" aria-label="Điều hướng khách hàng">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              className={activeTab === id ? "active" : ""}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <AccountMenu
          user={user}
          roleLabel="Khách hàng PlotFarm"
          onProfile={() => setActiveTab("profile")}
          onNotificationNavigate={(link) => {
            const tab = new URLSearchParams((link || "").split("?")[1] || "").get("tab");
            if (tab) selectTab(tab);
          }}
          onLogout={onLogout}
        />
      </header>
      <section className="dashboard-shell">
        <p className="eyebrow">KHU VƯỜN CỦA BẠN</p>
        <h1>
          Chào mừng, <em>{user.name.split(" ").pop()}.</em>
        </h1>
        <p className="dashboard-lead">
          Quản lý mùa vụ, chăm sóc và nông sản của bạn trong một nơi.
        </p>
        <nav className="user-tabs" aria-label="Điều hướng tài khoản">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              className={activeTab === id ? "active" : ""}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        {notice && (
          <p className="dashboard-notice" role="status">
            {notice}
          </p>
        )}
        {activeTab === "gardens" && (
          <>
            <div className="user-summary">
              <div>
                <span>Hợp đồng của tôi</span>
                <strong>{rentals.length}</strong>
              </div>
              <div>
                <span>Đang canh tác</span>
                <strong>{rentals.length ? "01" : "00"}</strong>
              </div>
              <div>
                <span>Email tài khoản</span>
                <strong className="user-email">{user.email}</strong>
              </div>
            </div>
            <section className="dashboard-panel rental-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">MY GARDENS</p>
                  <h2>Những ô đất đang thuê</h2>
                </div>
                <button
                  className="dashboard-link-button"
                  onClick={() => setActiveTab("find")}
                >
                  Khám phá ô đất <span>→</span>
                </button>
              </div>
              {loading && (
                <p className="loading-state" role="status">
                  Đang tải khu vườn...
                </p>
              )}
              {error && (
                <p className="dashboard-error" role="alert">
                  {error}
                </p>
              )}
              {!loading && !error && rentals.length === 0 && (
                <p className="empty-state">
                  Bạn chưa có hợp đồng nào. Hãy chọn một ô đất cho mùa vụ đầu
                  tiên.
                </p>
              )}
              {rentals.length > 0 && (
                <>
                  {rentals.some(
                    (rental) =>
                      rental.trang_thai_canh_tac === "san_sang_thu_hoach",
                  ) && (
                    <div
                      style={{
                        background: "#e8f5e9",
                        border: "1px solid #c8e6c9",
                        borderRadius: "8px",
                        padding: "14px 18px",
                        marginBottom: "16px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                      }}
                    >
                      <div>
                        <strong style={{ color: "#1b5e20", fontSize: "14px" }}>
                          🌾 Nông sản đã sẵn sàng thu hoạch!
                        </strong>
                        <p
                          style={{
                            margin: "4px 0 0",
                            color: "#2e7d32",
                            fontSize: "12px",
                          }}
                        >
                          Nông dân đã hoàn tất vụ mùa. Hãy đăng ký hình thức nhận tại nông trại hoặc giao tận nơi ngay hôm nay.
                        </p>
                      </div>
                      <button
                        className="primary-button"
                        style={{
                          padding: "8px 14px",
                          fontSize: "12px",
                          whiteSpace: "nowrap",
                        }}
                        onClick={() => setActiveTab("harvest")}
                      >
                        Đăng ký nhận nông sản →
                      </button>
                    </div>
                  )}
                  <div className="rental-list">
                    {rentals.map((rental) => (
                      <article className="rental-item" key={rental.ma_hop_dong}>
                        <div>
                          <strong>{rental.so_hieu_o}</strong>
                          <span>{rental.ten_o_dat}</span>
                        </div>
                        <div>
                          <small>Thời hạn</small>
                          <span>
                            {formatDate(rental.ngay_bat_dau)} -{" "}
                            {formatDate(rental.ngay_ket_thuc)}
                          </span>
                        </div>
                        <div>
                          <small>Trạng thái</small>
                          <b>
                            {rental.trang_thai_canh_tac === "san_sang_thu_hoach" ? (
                              <span style={{ color: "#2e7d32" }}>
                                🌾 Sẵn sàng thu hoạch
                              </span>
                            ) : rental.trang_thai_canh_tac === "da_thu_hoach" || rental.trang_thai_hop_dong === "da_ket_thuc" ? (
                              <span style={{ color: "#198754" }}>Đã hoàn tất thu hoạch</span>
                            ) : (
                              rentalStatusLabel(rental)
                            )}
                          </b>
                        </div>
                        <div>
                          <small>Thao tác</small>
                          {rental.trang_thai_canh_tac === "san_sang_thu_hoach" ? (
                            <button
                              style={{
                                background: "#2d6a4f",
                                color: "#fff",
                                fontWeight: "bold",
                              }}
                              onClick={() => {
                                setSelectedHarvestRental(
                                  String(rental.ma_hop_dong),
                                );
                                setActiveTab("harvest");
                              }}
                            >
                              Nhận nông sản →
                            </button>
                          ) : rental.trang_thai_canh_tac === "da_thu_hoach" || rental.trang_thai_hop_dong === "da_ket_thuc" ? (
                            <button onClick={() => openRentalDetail(rental)}>
                              Xem chi tiết →
                            </button>
                          ) : (
                            <button onClick={() => setActiveTab("live")}>
                              Xem vườn →
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}
        {activeTab === "find" && (
          <section className="dashboard-panel marketplace-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">TÌM KIẾM & LỌC</p>
                <h2>Chọn ô đất cho mùa vụ mới</h2>
              </div>
              <span className="result-count">
                {filteredPlots.length} ô còn trống
              </span>
            </div>
            {loading && (
              <p className="loading-state" role="status">
                Đang tải danh sách ô đất...
              </p>
            )}
            <div className="plot-filters">
              <input
                value={filters.search}
                onChange={(event) =>
                  setFilters({ ...filters, search: event.target.value })
                }
                placeholder="Tìm theo mã, vị trí..."
              />
              <select
                value={filters.soil}
                onChange={(event) =>
                  setFilters({ ...filters, soil: event.target.value })
                }
              >
                <option>Tất cả loại đất</option>
                <option>Đất thịt hữu cơ</option>
                <option>Đất phù sa</option>
              </select>
              <select
                value={filters.maxPrice}
                onChange={(event) =>
                  setFilters({ ...filters, maxPrice: event.target.value })
                }
              >
                <option>Tất cả mức giá</option>
                <option value="450000">Dưới 450.000đ/tháng</option>
                <option value="600000">Dưới 600.000đ/tháng</option>
              </select>
            </div>
            <div className="user-plot-grid">
              {filteredPlots.map((plot) => (
                <article className="user-plot-card" key={plot.id}>
                  <div
                    className="plot-card-art"
                    style={{
                      backgroundImage: plotBackground(plot.image || plot.image_url || plot.hinh_anh_o_dat),
                    }}
                  >
                    <span>TRỐNG</span>
                    <strong>{plot.code}</strong>
                  </div>
                  <div className="plot-card-content">
                    <h3>{plot.location}</h3>
                    <p>
                      {plot.soil} · {plot.area}m²
                    </p>
                    <small>
                      {plot.description ||
                        "Ô đất đã được chuẩn bị sẵn cho mùa vụ mới."}
                    </small>
                    <div>
                      <b>{formatMoney(plot.price)}</b>
                      <span>/ tháng</span>
                      <button onClick={() => openBooking(plot)}>
                        Thuê ô này →
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {!loading && filteredPlots.length === 0 && (
              <p className="empty-state">
                Không có ô đất phù hợp. Hãy thử nới rộng bộ lọc.
              </p>
            )}
          </section>
        )}
        {activeTab === "journal" && (
          <section className="dashboard-panel content-panel">
            <p className="eyebrow">NHẬT KÝ CANH TÁC</p>
            <h2>Tiến độ mùa vụ của bạn</h2>
            <div className="growth-progress">
              <span style={{ width: "64%" }} />
            </div>
            <div className="growth-stages">
              <div className="done">
                <b>01</b>
                <span>
                  Gieo hạt<small>12/08/2026</small>
                </span>
              </div>
              <div className="done">
                <b>02</b>
                <span>
                  Cây con<small>20/08/2026</small>
                </span>
              </div>
              <div className="current">
                <b>03</b>
                <span>
                  Sinh trưởng<small>Đang cập nhật</small>
                </span>
              </div>
              <div>
                <b>04</b>
                <span>
                  Thu hoạch<small>Dự kiến 25/09</small>
                </span>
              </div>
            </div>
            <article className="journal-entry">
              <div className="journal-entry-image" />
              <div>
                <small>Hôm qua · Minh Phúc, nông dân phụ trách</small>
                <h3>Cây phát triển khỏe, lá xanh đều</h3>
                <p>
                  Đã tưới nước buổi sáng và bổ sung phân hữu cơ vi sinh. Độ ẩm
                  đất hiện tại 68%.
                </p>
                <button
                  onClick={() => showNotice("Đã mở toàn bộ nhật ký mùa vụ.")}
                >
                  Xem chi tiết nhật ký →
                </button>
              </div>
            </article>
          </section>
        )}
        {activeTab === "live" && (
          <section className="dashboard-panel content-panel live-panel">
            <div>
              <p className="eyebrow">CAMERA TRỰC TIẾP</p>
              <h2>Quan sát khu vườn theo thời gian thực</h2>
              <p>Xem camera của ô đất trong hợp đồng đang hiệu lực. Khi gặp sự cố, bạn có thể gửi yêu cầu hỗ trợ tới nông trại.</p>
              {rentals.filter((rental) => rental.trang_thai_hop_dong === 'hieu_luc').map((rental) => <article key={rental.ma_hop_dong}><h3>Ô {rental.so_hieu_o}</h3><PlotCamera plotId={rental.ma_o_dat || rental.so_hieu_o} /></article>)}
              <button
                className="primary-button"
                onClick={() => selectTab("support")}
              >
                Gửi yêu cầu hỗ trợ <span>→</span>
              </button>
            </div>
            {rentals.filter((rental) => rental.trang_thai_hop_dong === 'hieu_luc').length === 0 && <div className="camera-frame" role="status" aria-label="Camera chưa kết nối">
              <span>Camera chưa kết nối</span>
            </div>}
          </section>
        )}
        {activeTab === "support" && (
          <section className="dashboard-panel form-panel">
            <div>
              <p className="eyebrow">YÊU CẦU CHĂM SÓC</p>
              <h2>Để nông dân chăm vườn cùng bạn</h2>
              <p>
                Gửi yêu cầu bón phân, tỉa cành, tưới nước hoặc xử lý sâu bệnh.
              </p>
            </div>
            {supportSent ? (
              <p className="form-success">
                Yêu cầu đã được gửi tới nông dân phụ trách.
              </p>
            ) : (
              <form onSubmit={submitSupport}>
                <select
                  name="rentalId"
                  value={selectedCareRental}
                  onChange={(event) =>
                    setSelectedCareRental(event.target.value)
                  }
                  required
                >
                  <option value="">Chọn ô đất</option>
                  {rentals.map((rental) => (
                    <option key={rental.ma_hop_dong} value={rental.ma_hop_dong}>
                      {rental.so_hieu_o} ·{" "}
                      {rental.ten_nong_dan
                        ? `Farmer: ${rental.ten_nong_dan}`
                        : "Chưa có farmer"}
                    </option>
                  ))}
                </select>
                <p className="assigned-farmer">
                  Farmer phụ trách:{" "}
                  <strong>
                    {rentals.find(
                      (rental) =>
                        String(rental.ma_hop_dong) ===
                        String(selectedCareRental),
                    )?.ten_nong_dan || "Sẽ hiển thị sau khi admin phân công"}
                  </strong>
                </p>
                <select name="serviceType" required>
                  <option value="">Chọn loại hỗ trợ</option>
                  {serviceTypes.map((service) => (
                    <option
                      key={service.ma_loai_dich_vu}
                      value={service.ma_loai_dich_vu}
                    >
                      {service.ten_dich_vu}
                    </option>
                  ))}
                </select>
                <input
                  name="schedule"
                  required
                  placeholder="Thời gian mong muốn"
                />
                <textarea
                  name="note"
                  required
                  placeholder="Mô tả tình trạng hoặc ghi chú cho nông dân"
                />
                <button className="primary-button">
                  Gửi yêu cầu <span>→</span>
                </button>
              </form>
            )}
            <div className="request-list">
              {serviceRequests.map((request) => (
                <article className="care-request" key={request.ma_yeu_cau}>
                  <div>
                    <strong>
                      {request.so_hieu_o} · {request.ten_dich_vu}
                    </strong>
                    <p>
                      Farmer: {request.ten_nong_dan_xu_ly || "Chưa có"} ·{" "}
                      {request.trang_thai_xu_ly}
                    </p>
                    {request.phan_hoi_cua_nha_vuon && (
                      <small>Phản hồi: {request.phan_hoi_cua_nha_vuon}</small>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
        {activeTab === "harvest" && (
          <section className="dashboard-panel form-panel">
            <div>
              <p className="eyebrow">QUẢN LÝ THU HOẠCH</p>
              <h2>Nhận thành quả từ khu vườn</h2>
              <p>Đăng ký địa chỉ và cách vận chuyển trước ngày thu hoạch.</p>
            </div>
            {selectedHarvestRental &&
              harvestDeliveries.some((item) => String(item.ma_hop_dong) === String(selectedHarvestRental)
                && item.trang_thai === "cho_khach_chon") && (
                <div
                  style={{
                    background: "#e8f5e9",
                    border: "1px solid #a5d6a7",
                    borderRadius: "6px",
                    padding: "10px 14px",
                    marginBottom: "16px",
                    color: "#1b5e20",
                    fontSize: "13px",
                  }}
                >
                  🌾 Ô đất này đã được nông dân xác nhận sẵn sàng thu hoạch! Vui lòng chọn hình thức nhận nông sản bên dưới để nông trại tiến hành chuẩn bị.
                </div>
              )}
            {harvestDeliveries.filter((item) => item.trang_thai === "cho_khach_chon").length === 0 ? (
              <p className="empty-state">{harvestDeliveries.some((item) => item.trang_thai === "cho_thu_hoach_dong_goi")
                ? "Đã gửi cách nhận hàng. Đang chờ Farmer thu hoạch, đóng gói và bàn giao."
                : harvestDeliveries.some((item) => item.trang_thai === "da_ban_giao_van_chuyen")
                  ? "Nông sản đã được Farmer xác nhận bàn giao. Chưa có mùa vụ mới chờ chọn cách nhận hàng."
                  : "Chưa có ô đất nào sẵn sàng thu hoạch. Khi Farmer cập nhật, form chọn hình thức nhận hàng sẽ tự mở khóa tại đây."}</p>
            ) : (
              <form onSubmit={async (event) => {
                event.preventDefault();
                const selected = harvestDeliveries.find((item) => String(item.ma_hop_dong) === selectedHarvestRental);
                if (!selected) return notify("Vui lòng chọn mùa vụ đang chờ nhận hàng.", "error");
                setHarvestSubmitting(true);
                try {
                  const fullAddress = shippingMethod === "Giao tận nơi"
                    ? `${harvestForm.address ? harvestForm.address + ", " : ""}${harvestDistrict ? harvestDistrict + ", " : ""}${harvestProvince}`
                    : "Nhận tại nông trại PlotFarm";
                  await chooseHarvestDelivery(selected.ma_hop_dong, {
                    hinh_thuc_nhan: shippingMethod === "Giao tận nơi" ? "giao_tan_noi" : "nhan_tai_nong_trai",
                    ten_nguoi_nhan: harvestForm.name,
                    so_dien_thoai_nhan: harvestForm.phone,
                    dia_chi_nhan: fullAddress,
                    ghi_chu_khach: harvestForm.note,
                  }, token);
                  setHarvestDeliveries((items) => items.map((item) => item.ma_hop_dong === selected.ma_hop_dong ? { ...item, trang_thai: "cho_thu_hoach_dong_goi" } : item));
                  setSelectedHarvestRental(String(harvestDeliveries.find((item) => item.ma_hop_dong !== selected.ma_hop_dong && item.trang_thai === "cho_khach_chon")?.ma_hop_dong || ""));
                  notify("Đã gửi yêu cầu đóng gói và giao hàng tới Farmer.");
                } catch (harvestError) {
                  notify(harvestError.message, "error");
                } finally {
                  setHarvestSubmitting(false);
                }
              }}>
                <select
                  value={selectedHarvestRental}
                  onChange={(event) =>
                    setSelectedHarvestRental(event.target.value)
                  }
                  required
                >
                  <option value="">Chọn ô đất</option>
                  {harvestDeliveries.filter((item) => item.trang_thai === "cho_khach_chon").map((delivery) => (
                    <option key={delivery.ma_hop_dong} value={delivery.ma_hop_dong}>
                      {delivery.so_hieu_o} · {delivery.ten_o_dat} · {delivery.ten_cay_trong || "Nông sản theo mùa vụ"}
                    </option>
                  ))}
                </select>
                <input required placeholder="Tên người nhận" value={harvestForm.name} onChange={(event) => setHarvestForm({ ...harvestForm, name: event.target.value })} />
                <input required placeholder="Số điện thoại" value={harvestForm.phone} onChange={(event) => setHarvestForm({ ...harvestForm, phone: event.target.value })} />
                <select
                  value={shippingMethod}
                  onChange={(event) => {
                    setShippingMethod(event.target.value);
                    if (event.target.value !== "Giao tận nơi") {
                      setHarvestProvince("");
                      setHarvestDistrict("");
                    }
                  }}
                  required
                >
                  <option value="">Chọn hình thức vận chuyển</option>
                  <option value="Giao tận nơi">Giao tận nơi</option>
                  <option value="Nhận tại nông trại">Nhận tại nông trại</option>
                </select>
                {shippingMethod === "Giao tận nơi" && (
                  <>
                    <select
                      value={harvestProvince}
                      onChange={(event) => {
                        setHarvestProvince(event.target.value);
                        setHarvestDistrict("");
                      }}
                      required
                    >
                      <option value="">Chọn tỉnh/thành phố</option>
                      {vietnamProvinces.map((province) => (
                        <option key={province.name} value={province.name}>
                          {province.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={harvestDistrict}
                      onChange={(event) =>
                        setHarvestDistrict(event.target.value)
                      }
                      required
                      disabled={!harvestProvince}
                    >
                      <option value="">Chọn quận/huyện</option>
                      {harvestDistricts.map((district) => (
                        <option key={district} value={district}>
                          {district}
                        </option>
                      ))}
                    </select>
                    <input required placeholder="Địa chỉ nhận hàng (Số nhà, tên đường...)" value={harvestForm.address} onChange={(event) => setHarvestForm({ ...harvestForm, address: event.target.value })} />
                  </>
                )}
                <textarea placeholder="Ghi chú cho Farmer (không bắt buộc)" value={harvestForm.note} onChange={(event) => setHarvestForm({ ...harvestForm, note: event.target.value })} />
                <button className="primary-button" disabled={harvestSubmitting}>
                  {harvestSubmitting ? "Đang xử lý..." : "Đăng ký nhận hàng"} <span>→</span>
                </button>
              </form>
            )}
          </section>
        )}
        {activeTab === "payments" && (
          <section className="dashboard-panel payment-history-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">PAYMENT HISTORY</p>
                <h2>Lịch sử giao dịch</h2>
              </div>
              <span className="result-count">{visiblePayments.length} giao dịch</span>
            </div>
            <div className="payment-filter-bar">
              <label htmlFor="payment-status-filter">Lọc trạng thái</label>
              <select id="payment-status-filter" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}>
                <option value="all">Tất cả</option>
                <option value="cho_thanh_toan">Chờ thanh toán</option>
                <option value="da_thanh_toan">Đã thanh toán</option>
                <option value="da_huy">Đã hủy</option>
              </select>
            </div>
            {paymentsLoading ? (
              <p className="loading-state" role="status">Đang tải lịch sử giao dịch...</p>
            ) : paymentsError ? (
              <div className="payment-history-error" role="alert">
                <p>{paymentsError}</p>
                <button type="button" className="outline-button" onClick={() => { setPaymentsLoading(true); setPaymentsError(''); loadPayments(); }}>Thử lại</button>
              </div>
            ) : !visiblePayments.length ? (
              <p className="empty-state">Bạn chưa có giao dịch thuê đất hoặc gia hạn nào.</p>
            ) : (
              <div className="user-payment-list">
                {visiblePayments.map((payment) => {
                  const relatedRental = rentals.find(
                    (rental) => String(rental.ma_hop_dong) === String(payment.contractId),
                  );
                  return (
                    <article key={payment.id} className="user-payment-item">
                      <div>
                        <strong>{payment.kind === "gia_han" ? "Gia hạn hợp đồng" : "Thuê ô đất"}</strong>
                        <p>{payment.contractCode} · Ô đất {payment.plot}</p>
                        <small>
                          Tạo ngày {formatDate(payment.createdAt)}
                          {payment.kind === "gia_han" && payment.extensionMonths
                            ? ` · +${payment.extensionMonths} tháng`
                            : ""}
                        </small>
                      </div>
                      <div className="user-payment-meta">
                        <strong>{formatMoney(payment.amount)}</strong>
                        <span className={`status-pill payment-${payment.status}`}>
                          {paymentStatusLabels[payment.status] || payment.status}
                        </span>
                        {relatedRental && (
                          <button type="button" className="dashboard-link-button" onClick={() => openRentalDetail(relatedRental)}>
                            Xem hợp đồng
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {activeTab === "profile" && (
          <ProfilePanel
            user={user}
            onSave={async (nextUser) => {
              try {
                const currentAuth = JSON.parse(
                  sessionStorage.getItem("plotfarm_auth") || "{}",
                );
                const updated = await updateCurrentUser(
                  {
                    name: nextUser.name,
                    email: nextUser.email,
                    phone: nextUser.phone,
                  },
                  token,
                );
                const mergedUser = { ...currentAuth.user, ...updated.data, ...nextUser };
                sessionStorage.setItem(
                  "plotfarm_auth",
                  JSON.stringify({ ...currentAuth, user: mergedUser }),
                );
                window.location.reload();
              } catch (saveError) {
                notify(saveError.message, "error");
                throw saveError;
              }
            }}
            onChangePassword={(payload) => changeCurrentPassword(payload, token)}
          />
        )}
      </section>
      {error && activeTab !== "gardens" && (
        <p className="dashboard-error" role="alert">
          {error}
        </p>
      )}
      {selectedPlot && (
        <div className="booking-backdrop">
          <form
            className="booking-modal"
            onSubmit={
              bookingStep === "details" ? continueToPayment : submitBooking
            }
          >
            <button
              type="button"
              className="modal-close"
              onClick={closeBooking}
            >
              ×
            </button>
            {bookingStep === "details" ? (
              <>
                <p className="eyebrow">
                  BƯỚC 1 / 2 · THUÊ Ô {selectedPlot.code}
                </p>
                <h2>Đặt mùa vụ của bạn</h2>
                <p>
                  {selectedPlot.area}m² · {selectedPlot.soil} ·{" "}
                  {formatMoney(selectedPlot.price)}/tháng
                </p>
                <label>
                  Thời hạn thuê
                  <select
                    value={booking.duration}
                    onChange={(event) =>
                      setBooking({ ...booking, duration: event.target.value })
                    }
                  >
                    {Array.from({ length: 12 }, (_, index) => index + 1).map(
                      (duration) => (
                        <option key={duration} value={duration}>
                          {duration} tháng · {formatMoney(selectedPlot.price * duration)}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Hạt giống / loại cây
                  <select
                    value={booking.crop}
                    onChange={(event) =>
                      setBooking({ ...booking, crop: event.target.value })
                    }
                  >
                    {crops.map((crop) => (
                      <option key={crop.ma_cay_trong} value={crop.ma_cay_trong}>
                        {crop.ten_cay_trong} ({crop.thoi_gian_sinh_truong_ngay} ngày)
                      </option>
                    ))}
                  </select>
                </label>
                {(() => {
                  const selCrop = crops.find(
                    (c) => String(c.ma_cay_trong) === String(booking.crop),
                  );
                  const rentalDays = Number(booking.duration) * 30;
                  if (selCrop && selCrop.thoi_gian_sinh_truong_ngay > rentalDays) {
                    const minMonths = Math.ceil(selCrop.thoi_gian_sinh_truong_ngay / 30);
                    return (
                      <div
                        style={{
                          padding: "12px 14px",
                          backgroundColor: "#fff3cd",
                          border: "1px solid #ffeeba",
                          borderRadius: "8px",
                          margin: "10px 0 16px",
                          color: "#856404",
                          fontSize: "13px",
                          lineHeight: "1.5",
                        }}
                      >
                        <strong>⚠️ Thời gian sinh trưởng vượt quá thời hạn thuê:</strong>
                        <p style={{ margin: "4px 0 8px" }}>
                          Cây <b>{selCrop.ten_cay_trong}</b> cần <b>{selCrop.thoi_gian_sinh_truong_ngay} ngày</b> để lớn, nhưng bạn chỉ chọn thuê <b>{rentalDays} ngày ({booking.duration} tháng)</b>.
                        </p>
                        <button
                          type="button"
                          className="outline-button"
                          style={{
                            fontSize: "12px",
                            padding: "6px 12px",
                            borderColor: "#856404",
                            color: "#856404",
                            fontWeight: "600",
                          }}
                          onClick={() => setBooking({ ...booking, duration: String(minMonths) })}
                        >
                          Tăng thời hạn thuê lên {minMonths} tháng →
                        </button>
                      </div>
                    );
                  }
                  return null;
                })()}
                <button className="primary-button booking-submit">
                  Xem lại & thanh toán <span>→</span>
                </button>
              </>
            ) : (
              <>
                <p className="eyebrow">BƯỚC 2 / 2 · XÁC NHẬN & THANH TOÁN</p>
                <h2>Xác nhận thông tin thuê</h2>
                <div className="booking-summary">
                  <div>
                    <span>Ô đất</span>
                    <strong>
                      {selectedPlot.code} · {selectedPlot.location}
                    </strong>
                  </div>
                  <div>
                    <span>Mùa vụ</span>
                    <strong>
                      {crops.find(
                        (crop) => String(crop.ma_cay_trong) === String(booking.crop),
                      )?.ten_cay_trong || "Chưa chọn"}{" "}
                      · {booking.duration} tháng
                    </strong>
                  </div>
                  <div>
                    <span>Tạm tính</span>
                    <strong>
                      {formatMoney(
                        selectedPlot.price * Number(booking.duration),
                      )}
                    </strong>
                  </div>
                </div>
                <label>
                  Phương thức thanh toán
                  <select
                    value={booking.payment}
                    onChange={(event) =>
                      setBooking({ ...booking, payment: event.target.value })
                    }
                  >
                    <option>Chuyển khoản</option>
                    <option>Ví điện tử</option>
                    <option>Thẻ quốc tế</option>
                  </select>
                </label>
                <p className="payment-note">
                  Thanh toán được xác nhận an toàn. Sau khi gửi, hệ thống sẽ tạo
                  hợp đồng và giữ ô đất cho bạn.
                </p>
                <div className="booking-actions">
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => setBookingStep("details")}
                  >
                    Quay lại
                  </button>
                  <button
                    className="primary-button booking-submit"
                    disabled={bookingSubmitting}
                  >
                    {bookingSubmitting ? "Đang gửi..." : "Xác nhận thuê ô"}{" "}
                    <span>→</span>
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {paymentModal}
      {cancelModal}
      {rentalDetailModal}
      {previewImage && <ImageLightbox {...previewImage} onClose={() => setPreviewImage(null)} />}
    </main>
  );
}

export default UserPage;
