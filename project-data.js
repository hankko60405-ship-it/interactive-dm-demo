/*
 * 公開示範版：美術館、展覽、作品與藝術家皆為虛構。
 * 換成你的 DM 只要改這個檔和 assets 裡的圖片。
 */
window.DM_PROJECT = {
  "brand": {
    "name": "霧岸美術館 MISTSHORE MUSEUM",
    "logoSvg": "./assets/brand/logo.png",
    "primaryColor": "#1f5c4d",
    "accentColor": "#174639",
    "backgroundColor": "#f8f4ea"
  },
  "dm": {
    "frontImage": "./assets/dm/front.jpg",
    "backImage": "./assets/dm/back.jpg",
    "panelCount": 3,
    "foldAxis": "horizontal",
    "defaultFold": 0.56,
    "flatFold": 0,
    "maxFoldAngle": 168,
    "panelAspectRatio": 2.12,
    "paperGrain": 0
  },
  "exhibition": {
    "title": "光停在這裡｜霧岸美術館",
    "dates": [
      {
        "label": "展期",
        "value": "2027.01.16 — 04.18"
      },
      {
        "label": "開放",
        "value": "週二至週日 10:00 — 18:00"
      }
    ],
    "organizer": "霧岸美術館（虛構）",
    "links": [],
    "subtitle": "互動折疊 DM 示範 · 內容皆為虛構"
  },
  "ui": {
    "locale": "zh-Hant",
    "showFoldSlider": true,
    "showRotate": true,
    "showZoom": true,
    "showReset": true
  },
  "accessibility": {
    "alt": "虛構美術館特展「光停在這裡」的橫式三片雙面 DM，沿兩條水平摺線上下交替收合。",
    "ariaLabel": "可折疊、旋轉與攤平的雙面 DM"
  }
};
