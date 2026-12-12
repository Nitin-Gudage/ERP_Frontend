export function extractErrorMessage(error, fallback = 'Something went wrong') {
  if (typeof error === 'string' && error.trim()) return error;
  const data = error?.response?.data;
  if (data) {
    if (data.data && typeof data.data === 'object' && !Array.isArray(data.data)) {
      const fieldMessages = Object.entries(data.data)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' | ');
      if (fieldMessages) {
        return `${data.message || 'Validation failed'} (${fieldMessages})`;
      }
    }
    if (data.message) return data.message;
  }
  if (error?.message === 'Network Error') {
    return 'Cannot connect to ERP backend server. Please verify the Spring Boot server is running on port 8080.';
  }
  return error?.message || fallback;
}

export function formatCurrency(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatQty(value, decimals = 2) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '0';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: '2-digit' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentMonthLabel() {
  return new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function isInCurrentMonth(value) {
  if (!value) return false;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

export function exportToCsv(filename, rows, columns) {
  if (!rows || rows.length === 0) return;
  const header = columns.map((c) => `"${c.label}"`).join(',');
  const lines = rows.map((row) =>
    columns
      .map((c) => {
        const raw = typeof c.accessor === 'function' ? c.accessor(row) : row[c.accessor];
        const safe = String(raw ?? '').replace(/"/g, '""');
        return `"${safe}"`;
      })
      .join(',')
  );
  const csv = [header, ...lines].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
