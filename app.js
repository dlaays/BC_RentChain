/* RentChain frontend - ethers.js v6
   1) Ganti CONTRACT_ADDRESS dengan alamat hasil deploy RentChain.sol.
   2) Pastikan ABI sesuai dengan smart contract yang dideploy.
*/
const CONTRACT_ADDRESS = "0x512761D88Fb7ce0d63eE3888D90b9D3D78E8Da0f";
const SEPOLIA_CHAIN_ID = 11155111n;

const ABI = [
  "function itemCounter() view returns (uint256)",
  "function rentalCounter() view returns (uint256)",
  "function addItem(string _name,string _description,uint256 _dailyRate,uint256 _deposit)",
  "function getItem(uint256 _itemId) view returns (tuple(uint256 id,string name,string description,uint256 dailyRate,uint256 deposit,address owner,bool available))",
  "function getAllItemIds() view returns (uint256[])",
  "function rentItem(uint256 _itemId,uint256 _durationDays) payable",
  "function returnItem(uint256 _rentalId)",
  "function getRental(uint256 _rentalId) view returns (tuple(uint256 id,uint256 itemId,address renter,uint256 startTime,uint256 durationDays,uint256 rentFee,uint256 deposit,uint8 status))",
  "function getRentalHistory(address _user) view returns (uint256[])",
  "event ItemRented(uint256 indexed rentalId,uint256 indexed itemId,address indexed renter,uint256 totalPayment)",
  "event ItemReturned(uint256 indexed rentalId,address indexed renter,uint256 refund)"
];

let provider;
let signer;
let contract;
let currentAccount = null;
let selectedItem = null;
let toastTimer;

const $ = (id) => document.getElementById(id);
const shortAddress = (address) => address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "-";
const eth = (value) => `${Number(ethers.formatEther(value)).toFixed(5).replace(/0+$/,"").replace(/\.$/,"")} ETH`;

function notify(message, isError = false) {
  const el = $("toast");
  el.textContent = message;
  el.className = `toast show${isError ? " error" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.className = "toast", 4200);
}

function requireConfiguredContract() {
  if (!ethers.isAddress(CONTRACT_ADDRESS)) {
    throw new Error("Alamat kontrak belum diatur. Isi CONTRACT_ADDRESS pada app.js.");
  }
}

async function ensureSepolia() {
  const network = await provider.getNetwork();
  if (network.chainId !== SEPOLIA_CHAIN_ID) {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0xaa36a7" }]
      });
    } catch (error) {
      if (error.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: "0xaa36a7",
            chainName: "Sepolia",
            nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
            rpcUrls: ["https://rpc.sepolia.org"],
            blockExplorerUrls: ["https://sepolia.etherscan.io"]
          }]
        });
      } else {
        throw error;
      }
    }
  }
}

async function connectWallet() {
  if (!window.ethereum) {
    notify("MetaMask belum terpasang. Instal ekstensi MetaMask terlebih dahulu.", true);
    return;
  }
  try {
    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    await ensureSepolia();
    // Refresh provider after switching network
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    currentAccount = await signer.getAddress();
    requireConfiguredContract();
    contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);

    $("connectBtn").textContent = shortAddress(currentAccount);
    $("networkBadge").textContent = "Ethereum Sepolia";
    $("networkBadge").className = "badge good";
    $("walletStatus").textContent = "Terhubung";
    $("walletShort").textContent = shortAddress(currentAccount);
    $("contractAddress").textContent = CONTRACT_ADDRESS;
    $("explorerLink").href = `https://sepolia.etherscan.io/address/${CONTRACT_ADDRESS}`;
    notify("Wallet berhasil terhubung.");
    await refreshAll();
  } catch (error) {
    notify(parseError(error), true);
  }
}

function parseError(error) {
  if (error?.shortMessage) return error.shortMessage;
  if (error?.reason) return error.reason;
  if (error?.message?.includes("user rejected")) return "Transaksi dibatalkan oleh pengguna.";
  return error?.message || "Terjadi kesalahan yang tidak diketahui.";
}

async function refreshAll() {
  if (!contract) return;
  await Promise.all([loadItems(), loadStats(), loadHistory(), loadOwnerActiveRentals()]);
}

async function loadStats() {
  try {
    const [items, rentals] = await Promise.all([
      contract.itemCounter(), contract.rentalCounter()
    ]);
    $("totalItems").textContent = items.toString();
    $("totalRentals").textContent = rentals.toString();
  } catch (error) {
    console.error(error);
  }
}

async function loadItems() {
  const grid = $("itemsGrid");
  grid.innerHTML = '<div class="empty-state">Memuat data barang dari blockchain...</div>';
  try {
    const ids = await contract.getAllItemIds();
    if (ids.length === 0) {
      grid.innerHTML = '<div class="empty-state">Belum ada barang. Jadilah pemilik pertama yang mendaftarkan barang.</div>';
      return;
    }
    const itemData = await Promise.all(ids.map(id => contract.getItem(id)));
    grid.innerHTML = "";
    itemData.forEach(item => {
      const card = document.createElement("article");
      card.className = "item-card";
      const available = item.available;
      const title = escapeHtml(item.name);
      const description = escapeHtml(item.description);
      card.innerHTML = `
        <div class="item-top">
          <div class="item-symbol">◇</div>
          <span class="status ${available ? "" : "unavailable"}">${available ? "TERSEDIA" : "DISEWA"}</span>
        </div>
        <h3>${title}</h3>
        <p class="item-desc">${description}</p>
        <div class="item-meta">
          <div><span>Harga / hari</span><strong>${eth(item.dailyRate)}</strong></div>
          <div><span>Deposit</span><strong>${eth(item.deposit)}</strong></div>
        </div>
        <button class="btn ${available ? "btn-primary" : "btn-outline"} full" ${available ? "" : "disabled"} data-rent="${item.id}">
          ${available ? "Sewa barang" : "Tidak tersedia"}
        </button>
      `;
      grid.appendChild(card);
    });
    grid.querySelectorAll("[data-rent]").forEach(button => {
      button.addEventListener("click", () => openRentDialog(
        itemData.find(item => item.id.toString() === button.dataset.rent)
      ));
    });
  } catch (error) {
    grid.innerHTML = `<div class="empty-state">Gagal memuat barang: ${escapeHtml(parseError(error))}</div>`;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;"
  })[char]);
}

function openRentDialog(item) {
  selectedItem = item;
  $("rentItemId").value = item.id.toString();
  $("rentItemTitle").textContent = `Sewa ${item.name}`;
  $("durationDays").value = 1;
  updatePaymentPreview();
  $("rentDialog").showModal();
}

function updatePaymentPreview() {
  if (!selectedItem) return;
  const days = BigInt(Math.max(1, Number($("durationDays").value) || 1));
  const rent = selectedItem.dailyRate * days;
  const total = rent + selectedItem.deposit;
  $("paymentPreview").innerHTML =
    `Biaya sewa: <strong>${eth(rent)}</strong><br>` +
    `Deposit: <strong>${eth(selectedItem.deposit)}</strong><br>` +
    `Total yang dibayar: <strong>${eth(total)}</strong>`;
}

async function submitRent(event) {
  event.preventDefault();
  if (!contract || !selectedItem) return notify("Hubungkan wallet terlebih dahulu.", true);
  try {
    const daysNumber = Number($("durationDays").value);
    if (!Number.isInteger(daysNumber) || daysNumber < 1 || daysNumber > 365) {
      throw new Error("Durasi harus antara 1 sampai 365 hari.");
    }
    const days = BigInt(daysNumber);
    const total = selectedItem.dailyRate * days + selectedItem.deposit;
    const button = $("rentForm").querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Menunggu konfirmasi...";
    const tx = await contract.rentItem(selectedItem.id, days, { value: total });
    notify("Transaksi dikirim. Menunggu konfirmasi blockchain...");
    await tx.wait();
    $("rentDialog").close();
    notify(`Penyewaan berhasil. Tx: ${shortAddress(tx.hash)}`);
    await refreshAll();
  } catch (error) {
    notify(parseError(error), true);
  } finally {
    const button = $("rentForm").querySelector('button[type="submit"]');
    button.disabled = false;
    button.textContent = "Bayar dan sewa";
  }
}

async function submitAddItem(event) {
  event.preventDefault();
  if (!contract) return notify("Hubungkan wallet terlebih dahulu.", true);
  try {
    const name = $("itemName").value.trim();
    const description = $("itemDescription").value.trim();
    const dailyRate = ethers.parseEther($("dailyRate").value);
    const depositValue = $("deposit").value.trim() || "0";
    const deposit = ethers.parseEther(depositValue);
    if (!name || dailyRate <= 0n) throw new Error("Nama dan harga sewa wajib diisi dengan benar.");

    const button = $("addItemForm").querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Mengirim transaksi...";
    const tx = await contract.addItem(name, description, dailyRate, deposit);
    notify("Pendaftaran barang dikirim ke blockchain...");
    await tx.wait();
    $("addItemForm").reset();
    notify("Barang berhasil didaftarkan ke blockchain.");
    await refreshAll();
  } catch (error) {
    notify(parseError(error), true);
  } finally {
    const button = $("addItemForm").querySelector('button[type="submit"]');
    button.disabled = false;
    button.textContent = "Daftarkan ke blockchain";
  }
}

async function loadHistory() {
  if (!contract || !currentAccount) return;
  const list = $("historyList");
  list.innerHTML = '<div class="empty-state small">Memuat riwayat...</div>';
  try {
    const ids = await contract.getRentalHistory(currentAccount);
    if (!ids.length) {
      list.innerHTML = '<div class="empty-state small">Belum ada riwayat penyewaan pada wallet ini.</div>';
      return;
    }
    const rentals = await Promise.all(ids.map(id => contract.getRental(id)));
    list.innerHTML = "";
    rentals.slice().reverse().forEach(rental => {
      const row = document.createElement("div");
      row.className = "history-row";
      const status = Number(rental.status) === 0 ? "Aktif" : "Dikembalikan";
      row.innerHTML = `
        <div><strong>Penyewaan #${rental.id}</strong>
        <small>Barang #${rental.itemId} · ${Number(rental.durationDays)} hari · ${status}</small></div>
        <a href="https://sepolia.etherscan.io/tx/" target="_blank" rel="noreferrer" aria-label="Etherscan">↗</a>
      `;
      list.appendChild(row);
    });
  } catch (error) {
    list.innerHTML = `<div class="empty-state small">${escapeHtml(parseError(error))}</div>`;
  }
}

async function loadOwnerActiveRentals() {
  const list = $("ownerRentals");
  if (!contract || !currentAccount) return;
  list.innerHTML = '<div class="empty-state small">Memeriksa penyewaan barang milik wallet ini...</div>';
  try {
    const rentedEvents = await contract.queryFilter(contract.filters.ItemRented(), 0, "latest");
    const active = [];
    for (const event of rentedEvents) {
      const rentalId = event.args.rentalId;
      const itemId = event.args.itemId;
      const item = await contract.getItem(itemId);
      if (item.owner.toLowerCase() !== currentAccount.toLowerCase()) continue;
      const rental = await contract.getRental(rentalId);
      if (Number(rental.status) === 0) active.push({ rentalId, itemId, rental });
    }
    if (!active.length) {
      list.innerHTML = '<div class="empty-state small">Tidak ada penyewaan aktif untuk barang milik wallet ini.</div>';
      return;
    }
    list.innerHTML = "";
    active.forEach(({ rentalId, itemId, rental }) => {
      const row = document.createElement("div");
      row.className = "history-row";
      const left = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = `Penyewaan #${rentalId} · Barang #${itemId}`;
      const detail = document.createElement("small");
      detail.textContent = `Penyewa ${shortAddress(rental.renter)} · Deposit ${eth(rental.deposit)}`;
      left.append(title, detail);
      const button = document.createElement("button");
      button.className = "btn btn-primary";
      button.textContent = "Konfirmasi kembali";
      button.addEventListener("click", () => returnRental(rentalId));
      row.append(left, button);
      list.appendChild(row);
    });
  } catch (error) {
    list.innerHTML = `<div class="empty-state small">Gagal membaca event: ${escapeHtml(parseError(error))}. Coba lagi atau gunakan Remix.</div>`;
  }
}

async function returnRental(rentalId) {
  if (!contract) return;
  try {
    const tx = await contract.returnItem(rentalId);
    notify("Konfirmasi pengembalian dikirim...");
    await tx.wait();
    notify("Pengembalian berhasil dan deposit telah diproses.");
    await refreshAll();
  } catch (error) {
    notify(parseError(error), true);
  }
}

// Tombol pengembalian pemilik dapat ditambahkan dari detail transaksi.
// Fungsi returnRental tersedia untuk pemanggilan dari UI lanjutan.

$("connectBtn").addEventListener("click", connectWallet);
$("refreshBtn").addEventListener("click", () => refreshAll().catch(e => notify(parseError(e), true)));
$("addItemForm").addEventListener("submit", submitAddItem);
$("rentForm").addEventListener("submit", submitRent);
$("durationDays").addEventListener("input", updatePaymentPreview);
$("closeDialog").addEventListener("click", () => $("rentDialog").close());

if (window.ethereum) {
  window.ethereum.on("accountsChanged", () => window.location.reload());
  window.ethereum.on("chainChanged", () => window.location.reload());
}
