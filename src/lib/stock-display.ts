// 'unavailable' comes from the SGI for items at zero stock or with no inventory of their own (kits):
// the store shows no stock label for them and does not let customers buy them.
export const STOCK_DISPLAY_MODES=['automatic','in_stock','out_of_stock','unavailable'] as const;
export type StockDisplayMode=typeof STOCK_DISPLAY_MODES[number];
export function stockDisplayMode(value:unknown):StockDisplayMode{
 return value==='in_stock'||value==='out_of_stock'||value==='unavailable'?value:'automatic';
}
export function manualStockLabel(value:unknown):{text:string;className:string}|null{
 const mode=stockDisplayMode(value);
 return mode==='in_stock'?{text:'EN STOCK',className:'bg-emerald-50 text-emerald-800'}:mode==='out_of_stock'?{text:'AGOTADO',className:'bg-red-600 text-white'}:null;
}
