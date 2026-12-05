// the 속보 lines' timing when there's no voice yet (the same as x-script.js lineMs)
export const lineMsOf = text => Math.max(2600, Math.min(8500, 1500 + String(text).length * 115));
