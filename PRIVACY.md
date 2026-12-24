# 게임펄스 · GamePulse 개인정보처리방침 / プライバシーポリシー / 隐私政策 / Privacy Policy

2026-12-25 · Chrome extension 2.5.0 · dev.aozaki@gmail.com

[한국어](#한국어) · [English](#english) · [日本語](#日本語) · [简体中文](#简体中文)

## 한국어

게임펄스는 게임사와 관계없이 개인이 만든 비공식 Chrome 확장 프로그램입니다. 게임별 리딤코드와 일정을 보여 주고, 사용자가 선택한 게임의 HoYoLAB 출석을 돕습니다. 이 방침은 Chrome 확장 프로그램에 적용됩니다.

**요약:** 개발자는 사용자 정보를 받는 서버를 운영하지 않습니다. 설정과 기록은 사용자의 Chrome 프로필에만 저장됩니다. 정보를 판매하거나 광고에 쓰지 않습니다.

### 기기에 저장하는 정보

| 항목 | 용도 |
|---|---|
| 언어, 테마, 지역과 시간대, 게임 보기 방식, 표시할 게임과 순서, 마지막 화면 | 화면 설정 유지 |
| 리딤코드의 읽음·사용 표시, 확인하거나 참여했다고 표시한 웹 이벤트 | 새 소식과 남은 할 일 표시 |
| 공개 게임 데이터 사본과 직전 정상 사본 | 오프라인 표시와 복구 |
| 출석 연동 여부, 출석 날짜·시각·횟수·결과 | 자동 출석과 중복 요청 방지 |
| HoYoLAB ID로 만든 SHA-256 비교값 | 로그인 계정이 바뀌었는지 확인 |
| 트릭컬 회원번호(직접 저장한 경우만) | 복사와 쿠폰 자동 입력 |

기기 간에 동기화하지 않습니다. 저장값은 별도로 암호화하지 않으므로 같은 Chrome 프로필을 쓰는 사람은 볼 수 있습니다.

### HoYoLAB 출석

- 사용자가 게임별로 연동하고 확인창에서 동의한 경우에만 작동합니다.
- 연동한 게임에 한해 HoYoLAB 서버에 출석 상태 조회, 출석, 계정 확인을 요청합니다. 이때 Chrome이 기존 HoYoLAB 로그인 쿠키를 HoYoLAB에 함께 보냅니다.
- 비밀번호와 쿠키 값을 읽거나 저장하지 않습니다.
- 설정 화면에 HoYoLAB ID 일부와 게임 UID, 서버를 보여 주지만 저장하지 않습니다.
- 연동을 해제하면 자동 출석이 멈추고 해당 출석 기록과 비교값을 지웁니다.

### 트릭컬 회원번호

- 저장은 선택 사항입니다.
- 자동 입력을 켜고 권한을 허용한 경우에만 공식 쿠폰 페이지(coupon.a.prod.service.trickcal.io)의 회원번호와 쿠폰 칸을 채웁니다. 제출은 하지 않습니다.
- 칸에 채운 값은 제출 전에도 해당 사이트가 읽을 수 있습니다.
- 자동 입력을 끄거나 회원번호를 지우면 권한 해제를 요청합니다. 클립보드에 복사한 번호는 남아 있을 수 있습니다.

### 접속하는 외부 서비스

| 대상 | 내용 |
|---|---|
| GitHub Pages (aozakicaelum.github.io) | 게임 일정 데이터 내려받기 |
| GachaFans, Kaption, GachaFeed, Game8, Ask Petit Planet, Promi, Marisa Impact, PickupCal, HoYoverse | 공개 코드와 일정 조회 |
| YouTube | 공식 채널의 방송 일정과 진행 여부 조회 |
| HoYoLAB | 공개 웹 이벤트 글 조회, 연동한 게임의 출석 |
| 게임사와 YouTube의 이미지 서버 | 캐릭터 이미지 표시 |
| 네이버 게임 라운지 (선택) | 허용한 경우 트릭컬 공지 조회 |
| ipwho.is (선택) | 허용한 경우 접속 IP로 국가와 시간대 추정 |

위 서비스는 접속 과정에서 IP 주소와 일반 접속 정보를 받으며 각자의 정책에 따라 처리합니다. 출석과 계정 확인을 뺀 요청에는 로그인 쿠키를 보내지 않습니다. ipwho.is에서는 국가와 시간대만 저장하고 IP 주소는 저장하지 않습니다. 선택 기능은 설정에서 끌 수 있습니다.

교환 페이지나 공지, 문의 링크를 누르면 해당 사이트가 열리고 그 사이트의 정책이 적용됩니다.

### 보관과 삭제

회원번호와 출석 기록은 설정에서 삭제하거나 연동을 해제해 지울 수 있습니다. 나머지 설정과 기록은 확장 프로그램을 제거하면 함께 삭제됩니다. 문의 메일은 답변에만 사용하고 처리가 끝나면 삭제합니다. 비밀번호, 인증번호, 쿠키는 보내지 마세요.

### 제한적 사용

게임펄스의 사용자 정보 이용은 [Chrome 웹 스토어 사용자 데이터 정책](https://developer.chrome.com/docs/webstore/program-policies/policies)과 제한적 사용 요건을 따릅니다. 정보는 위에 적은 기능을 제공하는 데만 사용합니다. 판매, 광고, 신용 평가에 쓰지 않으며 개발자가 사용자의 정보를 열람하지 않습니다. 사용자가 직접 보낸 문의 메일은 예외입니다.

방침이 바뀌면 이 페이지에 공개합니다. 문의: dev.aozaki@gmail.com

## English

GamePulse is an unofficial Chrome extension made by an individual developer, independent of all game publishers. It shows redeem codes and schedules and helps with HoYoLAB check-in for the games you choose. This policy covers the Chrome extension.

**In short:** The developer does not run a server that receives your information. Settings and records stay in your Chrome profile. Nothing is sold or used for advertising.

### Stored on your device

| Item | Purpose |
|---|---|
| Language, theme, region and time zone, game view, visible games and order, last view | Keep your display settings |
| Read and used marks for codes, web events you have seen or marked as joined | Show what is new and what is left to do |
| Copy of public game data and one previous valid copy | Offline display and recovery |
| Check-in link state, check-in date, time, count and result | Daily check-in and preventing duplicate requests |
| SHA-256 comparison value derived from the HoYoLAB ID | Detect that a different account is signed in |
| Trickcal member ID, only if you save it | Copying and coupon autofill |

Nothing is synced between devices. Stored values are not separately encrypted, so anyone using the same Chrome profile can see them.

### HoYoLAB check-in

- It works only after you link a game and agree in the confirmation dialog.
- For linked games, the extension asks HoYoLAB for the check-in status, submits the check-in and confirms the account. Chrome includes your existing HoYoLAB sign-in cookies in these requests to HoYoLAB.
- The extension does not read or store passwords or cookie values.
- Settings show a partly masked HoYoLAB ID, game UIDs and servers. These are not saved.
- Unlinking a game stops its check-in and deletes its check-in record and comparison value.

### Trickcal member ID

- Saving it is optional.
- Only if you turn on autofill and grant permission, the extension fills the member ID and coupon fields on the official coupon page (coupon.a.prod.service.trickcal.io). It never submits the form.
- The site can read filled values before you submit.
- Turning autofill off or deleting the ID requests removal of the permission. A copied ID may remain on your clipboard.

### External services

| Service | Purpose |
|---|---|
| GitHub Pages (aozakicaelum.github.io) | Download game schedule data |
| GachaFans, Kaption, GachaFeed, Game8, Ask Petit Planet, Promi, Marisa Impact, PickupCal, HoYoverse | Read public codes and schedules |
| YouTube | Read livestream times and live status of official channels |
| HoYoLAB | Read public web event posts, check in for linked games |
| Publisher and YouTube image servers | Show character images |
| NAVER Game Lounge (optional) | Read Trickcal notices if you allow it |
| ipwho.is (optional) | Estimate country and time zone from your IP address if you allow it |

These services receive your IP address and ordinary connection data and handle them under their own policies. Apart from check-in and account confirmation, requests are sent without sign-in cookies. Only the country and time zone from ipwho.is are saved, not the IP address. Optional features can be turned off in settings.

Links to redemption pages, notices and contact open the respective site, whose own policy applies.

### Retention and deletion

You can delete the member ID in settings and remove check-in records by unlinking. Other settings and records are deleted when you remove the extension. Support emails are used only to reply and are deleted once resolved. Do not send passwords, verification codes or cookies.

### Limited Use

GamePulse's use of user information complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including the Limited Use requirements. Information is used only to provide the features described above. It is not sold or used for advertising or credit decisions, and the developer does not read users' information, except for support emails you choose to send.

Changes are published on this page. Contact: dev.aozaki@gmail.com

## 日本語

ゲームパルス（GamePulse）は、各ゲーム会社とは関係のない個人が制作した非公式の Chrome 拡張機能です。交換コードや日程を表示し、選択したゲームの HoYoLAB チェックインを補助します。この方針は Chrome 拡張機能に適用されます。

**要点:** 開発者は利用者の情報を受け取るサーバーを運営していません。設定と記録は利用者の Chrome プロフィールにのみ保存されます。情報の販売や広告への利用は行いません。

### 端末に保存する情報

| 項目 | 用途 |
|---|---|
| 言語、テーマ、地域とタイムゾーン、ゲームの表示方法、表示するゲームと順序、最後の画面 | 表示設定の維持 |
| 交換コードの既読・使用済み、確認済みまたは参加済みにした Web イベント | 新着と残りの用事の表示 |
| 公開ゲームデータの写しと直前の正常な写し | オフライン表示と復旧 |
| チェックイン連携の有無、日付・時刻・回数・結果 | 自動チェックインと重複防止 |
| HoYoLAB ID から作る SHA-256 照合値 | ログイン中のアカウント変更の検出 |
| トリッカルの会員番号（保存した場合のみ） | コピーとクーポンの自動入力 |

端末間の同期は行いません。保存値は個別に暗号化しないため、同じ Chrome プロフィールの利用者は閲覧できます。

### HoYoLAB チェックイン

- ゲームごとに連携し、確認画面で同意した場合にのみ動作します。
- 連携したゲームに限り、HoYoLAB に状況の照会、チェックイン、アカウント確認を要求します。その際、Chrome が既存の HoYoLAB ログイン Cookie を HoYoLAB に送信します。
- パスワードや Cookie の値を読み取ったり保存したりしません。
- 設定画面に HoYoLAB ID の一部、ゲーム UID、サーバーを表示しますが、保存はしません。
- 連携を解除すると自動チェックインを停止し、該当する記録と照合値を削除します。

### トリッカルの会員番号

- 保存は任意です。
- 自動入力を有効にして権限を許可した場合にのみ、公式クーポンページ（coupon.a.prod.service.trickcal.io）の会員番号欄とクーポン欄に入力します。送信はしません。
- 入力した値は、送信前でも該当サイトが読み取れます。
- 自動入力を無効にするか番号を削除すると、権限の解除を要求します。コピーした番号はクリップボードに残る場合があります。

### 接続する外部サービス

| 接続先 | 内容 |
|---|---|
| GitHub Pages (aozakicaelum.github.io) | ゲーム日程データの取得 |
| GachaFans、Kaption、GachaFeed、Game8、Ask Petit Planet、Promi、Marisa Impact、PickupCal、HoYoverse | 公開コードと日程の参照 |
| YouTube | 公式チャンネルの配信予定と配信状況の参照 |
| HoYoLAB | 公開 Web イベント投稿の参照、連携したゲームのチェックイン |
| ゲーム会社と YouTube の画像サーバー | キャラクター画像の表示 |
| NAVER ゲームラウンジ（任意） | 許可した場合のトリッカルのお知らせ参照 |
| ipwho.is（任意） | 許可した場合の IP による国とタイムゾーンの推定 |

これらのサービスは接続時に IP アドレスと一般的な接続情報を受け取り、各社の方針に従って扱います。チェックインとアカウント確認を除き、ログイン Cookie は送信しません。ipwho.is から保存するのは国とタイムゾーンのみで、IP アドレスは保存しません。任意の機能は設定で無効にできます。

交換ページ、お知らせ、お問い合わせのリンクを開くと、該当サイトの方針が適用されます。

### 保管と削除

会員番号は設定で、チェックイン記録は連携の解除で削除できます。その他の設定と記録は、拡張機能を削除すると一緒に削除されます。お問い合わせのメールは返信にのみ使用し、対応後に削除します。パスワード、認証コード、Cookie は送らないでください。

### 限定的な使用

ゲームパルスによる利用者情報の利用は、[Chrome ウェブストアのユーザーデータポリシー](https://developer.chrome.com/docs/webstore/program-policies/policies)と限定的な使用の要件に従います。情報は上記の機能の提供にのみ使用します。販売、広告、信用評価には使用せず、開発者が利用者の情報を閲覧することはありません。利用者が送ったお問い合わせメールは例外です。

変更があればこのページで公開します。お問い合わせ: dev.aozaki@gmail.com

## 简体中文

游戏脉搏（GamePulse）是由个人制作的非官方 Chrome 扩展程序，与各游戏公司无关。它显示兑换码和日程，并协助您为所选游戏完成 HoYoLAB 签到。本政策适用于 Chrome 扩展程序。

**摘要：** 开发者不运营接收用户信息的服务器。设置和记录仅保存在您的 Chrome 个人资料中。不会出售信息，也不会用于广告。

### 保存在设备上的信息

| 项目 | 用途 |
|---|---|
| 语言、主题、地区与时区、游戏显示方式、显示的游戏及顺序、上次查看的页面 | 保留显示设置 |
| 兑换码的已读和已使用标记、已查看或标记为已参加的网页活动 | 提示新内容和待办事项 |
| 公开游戏数据的副本及上一份有效副本 | 离线显示与恢复 |
| 签到关联状态、签到日期、时间、次数和结果 | 自动签到并避免重复请求 |
| 由 HoYoLAB ID 生成的 SHA-256 比对值 | 检测登录账号是否变更 |
| 嘟嘟脸恶作剧会员编号（仅在您保存时） | 复制和自动填写优惠码 |

不会在设备之间同步。保存的内容未单独加密，使用同一 Chrome 个人资料的人可以查看。

### HoYoLAB 签到

- 仅在您关联游戏并在确认窗口中同意后运行。
- 仅针对已关联的游戏向 HoYoLAB 查询签到状态、提交签到并确认账号。此时 Chrome 会将现有的 HoYoLAB 登录 Cookie 发送给 HoYoLAB。
- 不读取或保存密码及 Cookie 值。
- 设置页面会显示部分隐藏的 HoYoLAB ID、游戏 UID 和服务器，但不会保存。
- 取消关联后会停止自动签到，并删除相应的签到记录和比对值。

### 会员编号（韩服）

- 是否保存由您决定。
- 仅在您开启自动填写并授予权限后，才会在官方优惠码页面（coupon.a.prod.service.trickcal.io）填写会员编号和优惠码。扩展程序不会提交表单。
- 填写的内容在提交之前也可能被该网站读取。
- 关闭自动填写或删除编号时会请求解除权限。已复制的编号可能仍保留在剪贴板中。

### 连接的外部服务

| 服务 | 内容 |
|---|---|
| GitHub Pages (aozakicaelum.github.io) | 下载游戏日程数据 |
| GachaFans、Kaption、GachaFeed、Game8、Ask Petit Planet、Promi、Marisa Impact、PickupCal、HoYoverse | 读取公开的兑换码和日程 |
| YouTube | 读取官方频道的直播时间和直播状态 |
| HoYoLAB | 读取公开的网页活动帖子，为已关联的游戏签到 |
| 游戏公司和 YouTube 的图片服务器 | 显示角色图片 |
| NAVER 游戏论坛（可选） | 在您允许后读取公告 |
| ipwho.is（可选） | 在您允许后根据 IP 推测国家和时区 |

上述服务会在连接时收到您的 IP 地址和一般连接信息，并按各自政策处理。除签到和账号确认外，请求不会携带登录 Cookie。来自 ipwho.is 的信息仅保存国家和时区，不保存 IP 地址。可选功能可在设置中关闭。

打开兑换页面、公告或联系链接后，适用相应网站的政策。

### 保留与删除

会员编号可在设置中删除，签到记录可通过取消关联清除。其他设置和记录会在移除扩展程序时一并删除。咨询邮件仅用于回复，处理完毕后删除。请勿发送密码、验证码或 Cookie。

### 有限使用

游戏脉搏对用户信息的使用遵守 [Chrome 应用商店用户数据政策](https://developer.chrome.com/docs/webstore/program-policies/policies)，包括有限使用要求。信息仅用于提供上述功能，不会出售，不会用于广告或信用评估，开发者也不会查看用户信息。您主动发送的咨询邮件除外。

如有变更，将在本页面公布。联系方式：dev.aozaki@gmail.com
