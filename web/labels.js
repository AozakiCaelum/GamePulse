import {languages,trans} from '../extension/src/i18n.js';
const words={
  rail:['내 게임','マイゲーム','我的游戏','My games'],
  saver:['데이터 절약 모드','データ節約モード','省流量模式','Data saver'],
  saving:['절약 모드','節約中','省流量','Data saver'],
  saverHelp:['자동 조회와 캐릭터 이미지 로딩을 멈춥니다. 새로고침을 누르면 변경된 데이터만 받습니다.','自動更新とキャラ画像の読み込みを停止します。手動更新で変更分だけを取得します。','暂停自动刷新和角色图片加载。手动刷新只下载更改的数据。','Pauses automatic checks and character images. Refresh manually to download changes.'],
  local:['내장 데이터','同梱データ','内置数据','Bundled data'],
  cache:['저장된 데이터','保存済みデータ','缓存数据','Saved data'],
  region:['게임 및 방송 지역','ゲーム・配信地域','游戏和直播地区','Game & broadcast region'],
  device:['기기 시간대','端末の時間帯','设备时区','Device time zone'],
  serverMinutes:['픽업 기준 서버 시간대','ガチャのサーバー時間帯','卡池服务器时区','Banner server time zone'],
  storageError:['저장 공간을 사용할 수 없습니다. 변경 사항은 이 창에서만 유지됩니다.','保存できません。この画面内でのみ有効です。','无法保存，仅本次有效。','Storage unavailable. Changes last until this page closes.'],
  policy:['화면을 보고 있는 동안 기본 6시간마다 새 데이터를 확인합니다. 만료가 확인된 코드는 숨기지만 일부 만료된 코드가 남아 있을 수 있습니다. 사용 표시는 이 브라우저에만 저장됩니다.','表示中は6時間ごとに確認します。期限切れが確認されたコードは非表示になりますが、一部残ることがあります。使用履歴はこのブラウザにのみ保存されます。','页面可见时每6小时检查更新。已确认过期的兑换码会被隐藏，但仍可能有失效的兑换码。使用记录仅存于此浏览器。','Checks for changes every 6 hours while visible. Confirmed expired codes are hidden, but some inactive codes may remain. Usage stays in this browser.'],
  collapse:['접기','閉じる','收起','Collapse'],
  expand:['펼치기','開く','展开','Expand'],
  close:['닫기','閉じる','关闭','Close'],
  open:['교환 페이지 열기','交換ページへ','前往兑换页','Open redemption page'],
  undoHint:['사용됨을 누르면 표시를 지울 수 있습니다.','使用済みを押して取り消せます。','点击已使用可撤销标记。','Select Used to clear the mark.']
};
export function dictionary(lang){
  const t=trans(lang),index=Object.keys(languages).indexOf(lang);
  return key=>words[key]?.[index] || t(key);
}
