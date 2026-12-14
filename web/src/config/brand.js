export const PUBLIC_BRAND = Object.freeze({
  name: 'OpsCarry',
  monogram: 'OC',
  status: 'selected-launch-brand',
  descriptor: 'Digital Shift Handover & Operational Logbook',
  shortDescriptor: 'Operational continuity across shifts',
  category: 'Digital shift handover software',
  primaryVertical: 'Mining & Quarry Operations',

  // Intentionally blank until the final stable public hostname is locked.
  canonicalBaseUrl: import.meta.env.VITE_PUBLIC_SITE_URL?.trim() || '',
})

export const INTERNAL_PRODUCT = Object.freeze({
  name: 'OpsCarry',
  codename: 'ShiftBridge',
})