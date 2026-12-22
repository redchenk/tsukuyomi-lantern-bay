const glyphs={
 hanabi:'<path d="M12 2v5m0 4v2M3 11h4m10 0h4M5.6 4.7l3 3m9.8-3.1-3 3M4.8 18l3.7-3.6m10.7 3.7-3.8-3.8M10 21c0-4 1-5 2-7m7-13v2m-1-1h2"/><circle cx="12" cy="11" r="1.6"/>',
 iris:'<circle cx="12" cy="12" r="9.7"/><path d="M14.4 2.8 19 11M21.1 9.2H11M19.1 18.5 14.2 10M9.5 21.3 5 13M2.8 14.8H13M4.8 5.4 9.8 14"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3Z M16.5 9.5l5 5m-5 0 5-5"/>',
 sound:'<path d="M2.5 9h4l5-4v14l-5-4h-4Z M15 8.5a5 5 0 010 7m3-10a9 9 0 010 13"/>',
 camera:'<path d="M3 7h4l2-3h6l2 3h4a1.5 1.5 0 011.5 1.5v10A1.5 1.5 0 0121 20H3a1.5 1.5 0 01-1.5-1.5v-10A1.5 1.5 0 013 7Z"/><circle cx="12" cy="13" r="4.1"/><path d="M19 10h.5"/>',
 full:'<path d="M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5"/>',
 exit:'<path d="M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6"/>',
 menu:'<path d="M3 7h18M3 12h18M3 17h12"/>',
 map:'<path d="M2 5l6.5-2 7 3L22 4v15l-6.5 2-7-3L2 20ZM8.5 3v15m7-12v15"/>',
 mouse:'<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 6v4"/>',
 walk:'<circle cx="13.7" cy="4.1" r="2"/><path d="m6 21 3.6-4.5 1.7-7 3 3 4.9.7M5.7 13l1.5-3.8 4.1-1.7m-.55 6 4.15 3.3 1.3 4.7"/>',
 wing:'<path d="M2.1 13.7 21.7 3.2 17.1 18l-6.6-2.4-3.8 4.8-.2-5.8Z M6.5 14.6l15.2-11.4-11.2 12.4"/>',
 up:'<path d="m5 15 7-7 7 7"/>',
 down:'<path d="m5 9 7 7 7-7"/>',
 eye:'<path d="M2 12s3.1-7 10-7 10 7 10 7-3.1 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3.2"/>',
 close:'<path d="m5 5 14 14M5 19 19 5"/>',
 pause:'<path d="M8 5v14m8-14v14" stroke-width="2.6"/>',
 play:'<path d="M6 3.6v16.8L20.4 12Z"/>',
 grid:'<rect x="2" y="3" width="20" height="18" rx="2"/><path d="M9 3v18m6-18v18M2 9h20M2 15h20"/>',
 plus:'<path d="M4 12h16M12 4v16"/>',minus:'<path d="M4 12h16"/>',
 locate:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.1"/><path d="M2 12h3m14 0h3M12 2v3m0 14v3"/>',
 home:'<path d="M2 7h20M5 10h14M6.5 7l-.8 13M17.5 7l.8 13M3.5 4q8.5 2.1 17 0M12 7v3"/>',
 link:'<path d="m10 7 2.5-2.5a5 5 0 0 1 7 7L17 14m-3 3-2.5 2.5a5 5 0 0 1-7-7L7 10m1.5 5.5 7-7"/>'
};
export function icon(node,name){
 node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[name]+'</svg>';
}
export function initialize(){
 for(const i of document.querySelectorAll('[data-icon]'))icon(i,i.dataset.icon);
}
