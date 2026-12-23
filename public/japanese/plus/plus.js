// 플러스 화면. 멤버십 칸은 마이페이지와 함께 쓰는 /shared/plusbox.js
import { mountPlus } from "/shared/plusbox.js";

// 결제가 열리기 전(NDPay.ready()가 거짓)과 뒤의 글을 바꿔 보인다: data-pay="soon" | "open"
document.querySelectorAll("[data-pay]").forEach((n) => { n.hidden = (n.dataset.pay === "open") !== window.NDPay.ready(); });
document.getElementById("prelaunch").hidden = window.NDPay.launched();   // 사전가입 혜택은 앱 출시 전까지만
document.getElementById("compare").innerHTML = window.NDPlus.compareTable();
mountPlus({ box: document.getElementById("box"), msg: document.getElementById("msg") });
