const ja_JP = {
  load_failed: 'ダッシュボードを読み込めませんでした',
  title: '監視ダッシュボード',
  colorPicker: {
    colors: '組み込み色',
    custom: 'カスタム',
    transparent: '透明',
    text_color: '文字色',
    red: '赤',
    orange: 'オレンジ',
    yellow: '黄',
    green: '緑',
    blue: '青',
    purple: '紫',
  },
  list: 'ダッシュボードリスト',
  save_builtin: {
    title: '組み込みダッシュボードとして保存',
    tags: 'タグ',
    collect_templates: '収集テンプレートを関連付け',
    collect_templates_placeholder: '収集テンプレートを選択してください',
    collect_templates_no_permission: '収集テンプレートを表示する権限がありません',
    collect_templates_failed: '収集テンプレートを読み込めませんでした',
    component: '保存先コンポーネント',
    component_required: '保存先コンポーネントを選択してください',
    name_required: 'ダッシュボード名を入力してください',
    disabled_component: '{{name}}（無効）',
    components_load_failed: 'コンポーネントを読み込めませんでした。ダイアログを閉じて再試行してください。',
    no_components: '利用可能なコンポーネントがありません。先にテンプレートセンターで作成してください。',
    invalid_configs: 'ダッシュボード設定を解析できないため、保存できません。',
    failed: '保存できませんでした。再試行してください。',
    success: '組み込みダッシュボードとして保存しました',
  },
  back_icon_tip: '前のページに戻る',
  back_icon_tip_is_built_in: '内蔵ダッシュボードに戻る',
  name: 'ダッシュボード名',
  tags: 'カテゴリータグ',
  ident: '英語識別子',
  ident_msg: 'アルファベット、数字、アンダースコアを入力してください',
  search_placeholder: 'ダッシュボード名、カテゴリータグ',
  empty_guide: {
    title: 'まだダッシュボードがありません',
    desc: 'ダッシュボードを新規作成するか、テンプレートセンターから組み込みのダッシュボードをワンクリックでインポートできます。',
    from_template: 'テンプレートセンターからインポート',
  },
  refresh_tip: '更新間隔が{{num}}s未満の場合、データは更新されません',
  refresh_btn: '更新',
  share_btn: '共有',
  export_btn: 'エクスポート（CSV）',
  clear_cache_btn: 'キャッシュをクリア',
  clear_cache_btn_tip: 'テーブルの列幅キャッシュをクリアします。ページをリフレッシュすると有効になります',
  inspect_btn: '調査',
  table_upgrade: {
    switch_title: 'TableNG にアップグレード',
    switch_content: '旧 Table の設定を自動移行しますか？',
    auto_upgrade: '自動アップグレード',
    switch_only: '種類のみ切替',
  },
  public: {
    name: '公開',
    unpublic: '非公開',
    public_cate: 'タイプ',
    cate: {
      '0': '匿名アクセス',
      '1': 'ログインアクセス',
      '2': '認証アクセス',
    },
    bgids: '認証ビジネスグループ',
    theme_link: {
      dark: 'ダークテーマリンク',
      light: 'ライトテーマリンク',
    },
  },
  sharing_link: {
    title: '共有リンクを生成',
    title_anonymous: '共有リンクを生成（匿名アクセス）',
    allow_anonymous: 'ログインなしの匿名アクセスを許可',
    expire_at: '有効期限',
    theme: 'テーマ',
    theme_default: 'システムに従う',
    theme_dark: 'ダーク',
    theme_light: 'ライト',
    note: '備考',
    note_placeholder: '備考（必須）例：顧客閲覧用',
    generate: 'リンクを生成',
    link: '共有リンク',
    expire_time: '有効期限',
    expired: '期限切れ',
    create_by: '作成者',
    revoke: '無効化',
    revoke_confirm: '無効化するとリンクは直ちに使えなくなります。続行しますか？',
    revoked: '無効化しました',
    anonymous_tip: '有効期限内はリンクを知っている人なら誰でもこのダッシュボードを閲覧し、参照データソースをクエリできます。共有にはご注意ください',
    recommend_tip: '匿名アクセスは下のリンクで実現します：有効期限内はログインなしでこのダッシュボードを閲覧できます。長期公開の場合は有効期限を「年」に設定してください',
    unit_hour: '時間',
    unit_day: '日',
    unit_month: 'ヶ月',
    unit_year: '年',
    fetch_failed: '共有リンクの取得に失敗しました',
    generate_failed: '共有リンクの生成に失敗しました',
    expire_out_of_range: '有効期限が表示可能な範囲を超えています（事実上無期限）。取り消して作成し直してください',
    set_public_confirm_title: 'このダッシュボードを「公開 - 匿名アクセス」にも設定しますか？',
    set_public_confirm_content:
      '共有リンクは作成された時点でログインなしにこのダッシュボードを開けるようになり、公開設定とは無関係に有効です。公開設定を更新しないと、一覧の「公開」列に匿名アクセスと表示されず、管理者はこのダッシュボードが外部に公開されていることに気付けません。確認すると、まず公開設定を「公開 - 匿名アクセス」として保存し、その後リンクを作成します。',
    set_public_confirm_ok: '匿名アクセスにして作成',
    set_public_failed: '公開設定の保存に失敗しました。共有リンクは作成されていません',
    revoke_failed: '共有リンクの無効化に失敗しました',
    config_load_failed: 'ダッシュボード設定を読み込めなかったため、匿名アクセスを設定できません。閉じて再試行してください',
    revoke_all_confirm_title: 'すべての匿名共有リンクを無効化しますか？',
    revoke_all_confirm_content:
      'このダッシュボードには有効期限内の匿名共有リンクが {{num}} 件あります。リンクの有効性は公開設定とは無関係のため、この種別に変更してもログインなしでダッシュボードを開けます。確認するとこのダッシュボードのすべての共有リンクを無効化してから設定を保存します。無効化は取り消せません。',
    revoke_all_ok: '無効化して保存',
    revoke_all_check_failed: 'このダッシュボードに匿名共有リンクが残っているか確認できませんでした。公開設定は保存されました。共有リンクのダイアログを開いて手動でご確認ください',
  },
  default_filter: {
    title: 'デフォルトフィルタ',
    public: '公開ダッシュボード',
    all: '所属ビジネスグループのダッシュボード',
    all_tip: 'このオプションは、所属するビジネスグループに結びついたすべてのダッシュボードを表示します',
  },
  create_title: 'ダッシュボードを作成',
  edit_title: 'ダッシュボードを編集',
  add_panel: 'グラフを追加',
  cluster: 'クラスター',
  full_screen: '全画面',
  exit_full_screen: '全画面を退出',
  copyPanelTip: 'パネル設定がコピーされました。"パネルを追加" > "パネルを貼り付け" をクリックして、設定JSONを貼り付けてパネルを作成します',
  batch: {
    import: '夜鶯ダッシュボード JSON をインポート',
    label: 'ダッシュボード JSON',
    import_grafana: 'Grafanaダッシュボードをインポート（非推奨）',
    import_grafana_tip:
      'Prometheus タイプのデータ ソースをインポートするダッシュボードだけがサポートされており、ナイチンゲールでサポートされているチャート タイプと関数もサポートされています <a>問題フィードバック</a>',
    import_grafana_url: 'Grafana ダッシュボードリンク（推奨）',
    import_kibana: 'Kibana ダッシュボードをインポート',
    import_kibana_tip:
      'Kibana Saved Objects から書き出した NDJSON を貼り付けるか選択します。パネルのデータソースは datasource という Elasticsearch 変数になり、インポート後に切り替えできます。',
    import_kibana_file: 'NDJSON ファイル',
    import_kibana_ndjson: 'NDJSON',
    import_kibana_default_datasource: 'デフォルトデータソース ID',
    import_kibana_default_datasource_tip: 'データソース変数の初期値だけに使います。空の場合は最初の Elasticsearch データソースが選ばれます。',
    import_kibana_panels: 'パネル',
    import_kibana_warnings: '変換メモ',
    import_grafana_url_label: 'Grafana ダッシュボードリンク',
    show_time_picker: '時間選択を表示',
    show_time_picker_tip: 'Grafana の一部のバージョンでは、キオスクモードで時間選択が表示されません。このオプションをオンにすると、本システムの時間選択を使用できます。',
    noSelected: 'ダッシュボードを選択してください',
    import_grafana_report: {
      title: '変換レポート',
      panels: 'パネル',
      targets: 'クエリターゲット',
      variables: '変数',
      dropped: '破棄',
      unsupported: 'サポート対象外',
      unsupported_empty: 'サポート対象外の設定は見つかりませんでした',
      ledger: '移行台帳',
      schema: 'スキーマバージョン',
      status: 'ステータス',
      version: 'バージョン',
      reason: '理由',
      scope: '範囲',
      path: 'パス',
      action: '処理',
      confirm: 'インポートを確認',
      back: '編集に戻る',
      copy: 'Markdown レポートをコピー',
      copied: 'レポートがコピーされました',
      convert_error: '変換に失敗しました',
      save_error: '保存に失敗しました',
    },
    import_builtin: '内蔵ダッシュボードをインポート',
    import_builtin_board: '内蔵ダッシュボード',
    clone: {
      name: '名前',
      result: '結果',
      errmsg: 'エラー情報',
    },
  },
  link: {
    title: 'ダッシュボードリンク',
    name: 'リンク名',
    url: 'リンクアドレス',
    isNewBlank: '新しいウィンドウで開くかどうか',
    dashboardIds_placeholder: 'ダッシュボードを選択してください',
  },
  var: {
    reference_delete_title: '変数 {{name}} を削除しますか？',
    reference_delete_content:
      'この変数はまだ {{total}} 件の設定から参照されています。削除しても設定内の参照は自動的に変更されないため、関連するクエリやリンクが正しく動作しなくなる可能性があります。それでも削除しますか？',
    reference_delete_confirm: 'それでも削除',
    rename_reference_title: '変数 {{name}} は参照されています',
    rename_reference_content:
      'この変数は {{total}} 件の設定から参照されています。名前を「{{newName}}」に変更するとき、参照も同時に更新しますか？名前だけを変更すると既存の参照はそのまま残り、関連するクエリやリンクが正しく動作しなくなる可能性があります。',
    rename_reference_update: '名前を変更して {{total}} 件の参照を更新',
    rename_reference_only: '名前だけ変更',
    rename_reference_back: '編集に戻る',
    references_renamed: '変数参照を {{total}} 件更新しました',
    vars: '変数',
    btn: '変数を追加',
    title: {
      list: '変数リスト',
      add: '変数を追加',
      edit: '変数を編集',
    },
    name: '変数名',
    name_msg: '数字とアンダースコアのみをサポート',
    name_repeat_msg: '変数名が重複しています',
    label: '表示名',
    type: '変数タイプ',
    type_map: {
      query: 'クエリ (Query)',
      custom: 'カスタム (Custom)',
      textbox: 'テキストボックス (Text box)',
      constant: '定数 (Constant)',
      datasource: 'データソース (Datasource)',
      datasourceIdentifier: 'データソース識別子 (Datasource ident)',
      hostIdent: 'ホスト識別子 (Host ident)',
    },
    hide: '変数を非表示',
    hide_map: {
      yes: 'はい',
      no: 'いいえ',
    },
    definition: '変数定義',
    definition_msg1: '変数定義を入力してください',
    definition_msg2: '変数定義は有効なJSONでなければなりません',
    reg: '正規表現',
    reg_tip: 'オプションとして、正規表現でオプションをフィルタリングできます。以下は、スラッシュで囲まれたパターンで構成される、入力済みの<a>正規表現リテラル</a>です',
    reg_tip2: 'オプションの一部を抽出したい場合は、<a>名前付きキャプチャグループを使用して表示テキストと値を分離できます</a>',
    reg_object_tip: '表示名と値が別の選択肢では、正規表現は値に一致させます。通常の一致では両方を保持し、名前付きグループ text/value は対応する項目だけを上書きします。',
    multi: '複数選択',
    allOption: '全選択を含む',
    allValue: 'カスタム全選択値',
    width: '幅',
    width_tip: '変数セレクターの幅を設定します。空の場合はデフォルトの180pxが使用されます',
    textbox: {
      defaultValue: 'デフォルト値',
      defaultValue_tip: 'オプション、初回のロード時のデフォルト値としてのみ使用',
    },
    custom: {
      definition: 'カンマ区切りのカスタム値',
    },
    constant: {
      definition: '定数値',
      defaultValue_tip: '非表示の定数値を定義',
    },
    datasource: {
      definition: 'データソースタイプ',
      defaultValue: 'デフォルト値',
      regex: 'データソースフィルタ',
      regex_tip:
        'オプション、オプションをフィルタリングするために正規表現を使用できます。ここに記入するのは<a>正規表現リテラル</a>で、それはスラッシュで囲まれたパターンで構成されます。',
    },
    hostIdent: {
      invalid: 'マシンの識別には承認されたアクセスが必要であり、ダッシュボードは匿名アクセス モードでアクセス失敗を引き起こします。',
      invalid2: 'ダッシュボードはマシン識別変数を使用して構成されており、匿名でアクセスすることはできません。',
    },
    help_tip: `
      変数の使用方法
      <1 />
      \${variable_name}: ダッシュボード変数値
      <1 />
      \${__field.name}: シーケンスの名前
      <1 />
      \${__field.value}: シーケンスの値
      <1 />
      \${__field.labels.X}: 指定したラベル値
      <1 />
      \${__field.labels.__name__}: 指標名
      <1 />
      \${__interval}: 時間間隔（秒）, 例えば 15s
      <1 />
      \${__interval_ms}: 時間間隔（ミリ秒）, 例えば 15000
      <1 />
      \${__range}: 時間範囲（秒）, 例えば 3600s
      <1 />
      \${__range_ms}: 時間範囲（ミリ秒）, 例えば 3600000
      <1 />
      \${__rate_interval}: 時間間隔（秒）, \${__interval} * 4
      <1 />
      \${__from}: 開始時間（ミリ秒）
      <1 />
      \${__from_date_seconds}: 開始時間（秒）
      <1 />
      \${__from_date_iso}: 開始時間, ISO 8601/RFC 3339
      <1 />
      上記の構文は \${__to} に適用されます
    `,
    help_tip_table_ng: `
      変数の使用方法
      <br />
      \${variable_name}: ダッシュボード変数値
      <br />
      \${__row.column_name}: 行の指定列の値
      <br />
      \${__interval}: 時間間隔（秒）, 例えば 15s
      <br />
      \${__interval_ms}: 時間間隔（ミリ秒）, 例えば 15000ms
      <br />
      \${__range}: 時間範囲（秒）, 例えば 3600s
      <br />
      \${__range_ms}: 時間範囲（ミリ秒）, 例えば 3600000ms
      <br />
      \${__rate_interval}: 時間間隔（秒）, \${__interval} * 4
      <br />
      \${__from}: 開始時間（ミリ秒）
      <br />
      \${__from_date_seconds}: 開始時間（秒）
      <br />
      \${__from_date_iso}: 開始時間, ISO 8601/RFC 3339
      <br />
      上記の構文は \${__to} に適用されます
    `,
  },
  row: {
    repeat: '変数で繰り返す',
    repeat_tip: '選択した変数の値ごとに行を作成します。複製された行は展開と折りたたみのみ可能です。',
    edit_title: 'グループを編集',
    delete_title: 'グループを削除',
    name: 'グループ名',
    delete_confirm: 'グループを削除しますか？',
    cancel: 'キャンセル',
    ok: 'グループとチャートを削除',
    ok2: 'グループのみを削除',
    panels: '{{count}} グラフ',
    panels_plural: '{{count}} グラフ',
  },
  panel: {
    title: {
      add: 'チャートを追加',
      edit: 'チャートを編集',
    },
    base: {
      title: 'パネル設定',
      name: 'タイトル',
      name_tip: 'テーブルタイプのチャートはタイトルを設定する必要があります。そうしないとパネル編集がテーブルヘッダーと競合します',
      link: {
        label: 'リンク',
        label_tip: `
          変数使用説明<br />
          \${variable_name}: ダッシュボード変数値
        `,
        btn: '追加',
        name: 'リンク名',
        name_msg: 'リンク名を入力してください',
        url: 'リンクアドレス',
        url_msg: 'リンクアドレスを入力してください',
        isNewBlank: '新しいウィンドウで開くかどうか',
      },
      description: '備考',
      repeatOptions: {
        title: 'チャートの繰り返し',
        byVariable: '変数',
        byVariableTip: '変数の値によってチャートを繰り返す',
        maxPerRow: '1行あたりの最大表示数',
      },
    },
    options: {
      legend: {
        displayMode: {
          label: '表示モード',
          table: 'テーブル',
          list: 'リスト',
          hidden: '非表示',
        },
        placement: '位置',
        max: '最大値',
        min: '最小値',
        avg: '平均値',
        sum: '合計値',
        last: '現在値',
        variance: '分散',
        stdDev: '標準偏差',
        series: '系列',
        seriesFilter: '系列をフィルタ',
        columns: '表示列',
        none: 'なし',
        behaviour: {
          label: 'クリックで行動',
          showItem: 'アイテムを表示',
          hideItem: 'アイテムを非表示',
        },
        selectMode: {
          label: '選択モード',
          single: '単一選択',
          multiple: '複数選択',
        },
        heightInPercentage: '高さパーセンテージ',
        sortBy: '並び替え列',
        sortBy_tip: '並び替える統計列を選択。未選択の場合は元の順序を維持',
        sortDir: '並び替え方向',
        sortDirAsc: '昇順',
        sortDirDesc: '降順',
        heightInPercentage_tip: 'Legendの高さはパネルの最大高さのパーセンテージを占めます。最小値は20%、最大値は80%です',
        widthInPercentage: '幅パーセンテージ',
        widthInPercentage_tip: 'Legendの幅はパネルの最大幅のパーセンテージを占めます。最小値は20%、最大値は80%です',
      },
      thresholds: {
        title: 'しきい値',
        btn: '追加',
        mode: {
          label: 'しきい値モード',
          tip: 'パーセントモードの計算式 Y軸最小値+(Y軸最大値-Y軸最小値)×(パーセント値/100)',
          absolute: '絶対値',
          percentage: 'パーセンテージ',
        },
      },
      thresholdsStyle: {
        label: 'しきい値スタイル',
        off: 'オフ',
        line: 'ライン',
        dashed: '破線',
        'line+area': 'ライン+エリア',
        'dashed+area': '破線+エリア',
      },
      tooltip: {
        mode: 'モード',
        sort: 'ソート',
      },
      valueMappings: {
        title: '値マッピング',
        btn: '追加',
        type: '条件',
        type_tip: '\n          <0>範囲値のデフォルト値: from=-Infinity; to=Infinity </0>\n          <1>特殊値Nullの説明: null、undefined、no dataに一致</1>\n        ',
        type_map: {
          special: '固定値(数値)',
          textValue: '固定値(テキスト値)',
          range: '範囲値',
          specialValue: '特殊値',
        },
        value_placeholder: '精確に一致する値',
        text: '表示テキスト',
        text_placeholder: 'オプション',
        color: '色',
        operations: '操作',
      },
      colors: {
        name: '色設定',
        scheme: '色のスキーム',
        reverse: '色を反転',
      },
      links: {
        label: 'リンク',
        add_btn: 'リンクを追加',
        edit_btn: 'リンクを編集',
        title: 'リンクタイトル',
        title_required: 'リンクタイトルは必須です',
        url: 'リンクURL',
        url_required: 'リンクURLは必須です',
        target_blank: '新しいウィンドウで開く',
      },
    },
    standardOptions: {
      title: '高度な設定',
      unit: '単位',
      unit_tip:
        '\n        <0>デフォルトでは SI short 形式を使用します（SI 接頭辞による自動スケーリング、基数 1000）。無効にするには none を選択してください</0>\n        <1>Data(SI): 基数は1000、単位はB、kB、MB、GB、TB、PB、EB、ZB、YB</1>\n        <2>Data(IEC): 基数は1024、単位はB、KiB、MiB、GiB、TiB、PiB、EiB、ZiB、YiB</2>\n        <3>bits: b</3>\n        <4>bytes: B</4>\n      ',
      datetime: '時間のフォーマット',
      min: '最小値',
      max: '最大値',
      decimals: '小数点以下桁数',
      displayName: '表示名',
      displayName_tip: 'シリーズ名をカスタム',
    },
    overrides: {
      columnWidth: '列幅',
      matcher: {
        id: 'マッチングタイプ',
        byFrameRefID: {
          option: 'クエリ条件名による',
          name: 'クエリ条件名',
        },
        byName: {
          option: 'フィールド名による',
          name: 'フィールド名',
        },
      },
    },
    custom: {
      title: 'チャートスタイル',
      calc: '値の計算',
      calc_tip: '時系列データにはすべての時間点のデータを計算する必要があります。非時系列データはこの設定を無視します',
      maxValue: '最大値',
      baseColor: '基本色',
      serieWidth: '名前の幅',
      sortOrder: '並び順',
      textMode: '表示モード',
      valueAndName: '値と名前',
      value: '値',
      name: '名前',
      gauge: {
        style: 'スタイル',
        style_arc: '弧',
        style_circle: '円',
        barStyle: 'バーのスタイル',
        barStyle_flat: 'フラット',
        barStyle_rounded: '角丸',
        textMode_none: 'なし',
        orientation: '配置方向',
        orientation_auto: '自動',
        orientation_horizontal: '横並び',
        orientation_vertical: '縦並び',
        barWidthFactor: 'バーの幅係数',
        segments: 'セグメント数',
        segmentSpacing: 'セグメント間隔',
        neutralValue: '中立値',
        neutralValue_tip: '未設定の場合、最小値から塗りつぶします',
        gradient: 'グラデーション',
        showThresholds: 'しきい値帯を表示',
        barGlow: 'バーの発光',
        centerGlow: '中央の発光',
        showLabels: 'ラベルを表示',
        showSparkline: 'スパークラインを表示',
      },
      background: '背景',
      colorMode: '色のモード',
      valueField: '値のフィールド',
      valueField_tip: 'Valueは予約語であり、時系列データの計算後のフィールド名として使用されます',
      valueField_tip2: '数値型のフィールドを選択する必要があります',
      nameField: '名前のフィールド',
      nameField_tip: 'シリーズの名前として名前のフィールドの値を使用します',
      colSpan: '1行あたりの最大表示数',
      colSpanTip: 'すぐに廃止されます。"自動"オプションを選択すると、下のレイアウト方向の設定が使用されます',
      colSpanAuto: '自動',
      textSize: {
        title: 'タイトルのフォントサイズ',
        value: '値のフォントサイズ',
      },
      colorRange: '色',
      reverseColorOrder: '色の順序を反転',
      colorDomainAuto: '自動 min/max 値',
      colorDomainAuto_tip: 'デフォルトでは、シリーズからminとmaxの値を自動的に取得します',
      fontBackground: '文字の背景色',
      detailName: 'リンク名',
      detailUrl: 'リンクアドレス',
      stat: {
        graphMode: 'チャートモード',
        none: '表示しない',
        area: 'ミニチャート',
        orientation: 'レイアウト方向',
        orientationTip: '"自動"を選択すると、チャートの幅と高さに応じて自動的にレイアウト方向が選択されます',
        orientationValueMap: {
          auto: '自動',
          vertical: '垂直',
          horizontal: '水平',
        },
      },
      pie: {
        countOfValueField: '値フィールドのカウント',
        countOfValueField_tip: '有効にすると、"値フィールド"の値に基づいてカウントします。そうでない場合は、"値フィールド"の値をデータとして表示します',
        legengPosition: '凡例の位置',
        max: '最大表示ブロック数',
        max_tip: '指定したブロック数を超える場合は、他のブロックとしてまとめて表示します',
        donut: 'ドーナツチャートモード',
        labelWithName: 'ラベルに名前を含める',
        labelWithValue: 'ラベルに値を表示する',
        detailName: 'リンク名',
        detailUrl: 'リンクアドレス',
      },
      table: {
        displayMode: '表示モード',
        showHeader: 'ヘッダーを表示',
        seriesToRows: 'シリーズの値を1行に表示',
        labelsOfSeriesToRows: 'ラベルの値を1行に表示',
        labelValuesToRows: '指定した集計次元の値を1行に表示',
        columns: '表示する列',
        aggrDimension: '表示する次元',
        sortColumn: 'デフォルトの並び順の列',
        sortOrder: 'デフォルトの並び順',
        link: {
          mode: 'リンクモード',
          cellLink: 'セルリンク',
          appendLinkColumn: 'リンク列を追加',
        },
        tableLayout: {
          label: 'テーブルレイアウト',
          label_tip:
            '固定レイアウトでは、列のデフォルト幅は列数に応じて均等になり、横スクロールバーは表示されません。自動レイアウトでは、列のデフォルト最大幅は150pxで、テーブルの内容がはみ出すと横スクロールバーが表示されます。',
          auto: '自動',
          fixed: '固定',
        },
        nowrap: 'セルを折り返さない',
        organizeFields: 'フィールドの整理',
        colorMode_tip:
          '色モードは"値フィールド"の色設定に影響します。値モードでは、色が値のテキストに適用されます。背景モードでは、色がフィールドが含まれるセルの背景色に適用されます。',
        pageLimit: 'ページ制限',
      },
      tableNG: {
        enablePagination: 'ページネーションを有効にする',
        showHeader: 'ヘッダーを表示',
        filterable: '列フィルターを有効にする',
        sortColumn: 'ソート列',
        sortOrder: 'ソート順',
        enableRowDetail: '行の詳細を有効にする',
        enableRowDetail_tip:
          '有効にすると、表の最初の列に詳細アイコンが表示されます。クリックすると、その行のすべてのフィールドと値を右側のドロワーで確認し、行またはフィールドをコピーできます。',
        rowDetail: {
          triggerTip: '行の詳細を表示',
          title: '詳細',
          tableTab: 'テーブル',
          jsonTab: 'JSON',
          field: 'フィールド',
          value: '値',
          copyRow: '行をコピー',
          copyFieldAndValue: 'フィールドと値をコピー',
          copyFieldValue: 'フィールド値をコピー',
        },
        cellOptions: {
          type: {
            label: 'セルタイプ',
            options: {
              none: 'デフォルト',
              'color-text': 'カラー テキスト',
              'color-background': 'カラー 背景',
              gauge: 'ゲージ (Gauge)',
            },
          },
          wrapText: 'テキストの折り返し',
          wrapText_tip:
            '有効にすると、セル内のテキストが自動的に折り返され、行の高さがテキストの行数に応じて調整されます。行データの量が多い場合は、パフォーマンスに影響を与える可能性があります。',
          'color-background': {
            mode: {
              label: '色のモード',
              options: {
                basic: '基本',
                gradient: 'グラデーション',
              },
            },
          },
          gauge: {
            mode: {
              label: 'ゲージモード',
              options: {
                basic: '基本',
                gradient: 'グラデーション',
                lcd: 'LCD',
              },
            },
            valueDisplayMode: {
              label: '数値表示',
              options: {
                color: '色',
                text: 'テキスト',
                hidden: '非表示',
              },
            },
          },
        },
      },
      text: {
        textColor: 'テキストの色',
        textDarkColor: 'ダークテキストの色',
        bgColor: '背景の色',
        textSize: 'テキストのサイズ',
        justifyContent: {
          name: '水平方向の配置',
          unset: '設定しない',
          flexStart: '左寄せ',
          center: '中央寄せ',
          flexEnd: '右寄せ',
        },
        alignItems: {
          name: '垂直方向の配置',
          unset: '設定しない',
          flexStart: '上寄せ',
          center: '中央寄せ',
          flexEnd: '下寄せ',
        },
        content: 'コンテンツ',
        content_placeholder: 'MarkdownとHTMLをサポート',
        content_tip:
          '\n          <0>デフォルトはシンプルモードで、上記の設定でシンプルなカードスタイルをカスタマイズできます</0>\n          <1>MarkdownとHTMLをサポート</1>\n          <2>MarkdownまたはHTMLを入力する場合は、上記の配置設定を閉じることをお勧めします</2>\n        ',
      },
      timeseries: {
        drawStyle: '描画モード',
        lineInterpolation: 'ライン補間',
        spanNulls: '空値を結ぶ',
        spanNulls_0: 'オフ',
        spanNulls_1: 'オン',
        lineWidth: 'ラインの幅',
        fillOpacity: '透明度',
        gradientMode: 'グラデーション',
        gradientMode_opacity: 'オン',
        gradientMode_none: 'オフ',
        stack: 'スタック',
        stack_normal: 'オン',
        stack_off: 'オフ',
        yAxis: {
          title: 'Y軸の設定',
          rightYAxis: {
            label: '右側Y軸を表示',
            normal: 'オン',
            off: 'オフ',
          },
        },
        showPoints: 'ポイントを表示',
        showPoints_always: '表示',
        showPoints_none: '非表示',
        pointSize: 'ポイントのサイズ',
        barAlignment: '棒グラフの配置',
        barAlignment_before: '前',
        barAlignment_center: '中央揃え',
        barAlignment_after: '後',
        barWidthFactor: '棒幅係数',
        barWidthFactor_tip: '時間バケット内で棒が占める幅の割合です。1 はバケット全体を埋め、0.6 は 60% を使用して残りを間隔にします。',
      },
      iframe: {
        src: 'iframeのURL',
      },
      aiButton: {
        style: 'ボタンスタイル',
        style_capsule: 'カプセル',
        style_icon: 'アイコン',
        style_antd: 'Ant Design',
        text: 'ボタンテキスト',
        text_tip: 'アイコンスタイルでは、ホバー時のツールチップに表示されます。それ以外のスタイルでは、ボタン上に表示されます。',
        text_placeholder: '空の場合は {{name}} を表示',
        type: 'ボタンタイプ',
        prompt: 'プロンプト',
        prompt_variables_title: '変数の使用方法',
        prompt_variables_tip: [
          '${variable_name}: ダッシュボード変数値',
          '${__interval}: 時間間隔（秒）, 例えば 15s、デフォルトは step',
          '${__interval_ms}: 時間間隔（ミリ秒）, 例えば 15000',
          '${__range}: 時間範囲（秒）, 例えば 3600s',
          '${__range_ms}: 時間範囲（ミリ秒）, 例えば 3600000',
          '${__rate_interval}: 時間間隔（秒）, ${__interval} * 4',
          '${__from}: 開始時間（ミリ秒）',
          '${__from_date_seconds}: 開始時間（秒）',
          '${__from_date_iso}: 開始時間, ISO 8601/RFC 3339',
          '${__from_date_local}: 開始時間 (ブラウザーのローカルタイムゾーン), YYYY-MM-DD HH:mm:ss',
          '上記の構文は ${__to} に適用されます',
        ].join('\n'),
        size: 'ボタンサイズ',
        size_small: '小',
        size_middle: '中',
        size_large: '大',
        autoExecute: 'すぐに実行',
        reuseConversation: '現在の会話を再利用',
      },
      heatmap: {
        xAxisField: 'X軸',
        yAxisField: 'Y軸',
        valueField: '値のフィールド',
      },
      barchart: {
        xAxisField: 'X軸',
        yAxisField: 'Y軸',
        colorField: '色のフィールド',
        barMaxWidth: '棒の最大幅',
        colorField_tip: 'Nameは予約語であり、シリーズ名の値として使用されます',
      },
      barGauge: {
        topn: '最大表示数',
        combine_other: 'その他',
        combine_other_tip: '最大表示数を超えるデータは、その他の項目としてまとめられます',
        otherPosition: {
          label: 'その他の位置',
          tip: 'その他の項目を表示する位置を選択します',
          options: {
            none: 'デフォルト',
            top: '最初',
            bottom: '最後',
          },
        },
        displayMode: '表示モード',
        namePlacement: {
          label: '名前の位置',
          options: {
            auto: '自動',
            top: '上部',
            bottom: '下部',
            left: '左',
            hidden: '非表示',
          },
        },
        sizing: {
          label: 'バーのサイズ',
          options: {
            auto: '自動',
            manual: '手動',
          },
        },
        minVizWidth: '最小幅',
        minVizHeight: '最小高さ',
        maxVizHeight: '最大高さ',
        valueMode: {
          label: '値の表示モード',
          color: '色',
          text: 'テキスト色',
          hidden: '非表示',
        },
      },
    },
    inspect: {
      title: '検査',
      query: 'クエリ',
      json: 'チャート設定',
    },
  },
  export: {
    copy: 'JSONの内容をクリップボードにコピー',
  },
  query: {
    title: 'クエリ条件',
    add_query_btn: 'クエリ条件を追加',
    add_expression_btn: '式を追加',
    transform: 'データ変換',
    datasource_placeholder: 'データソースを選択してください',
    datasource_msg: 'データソースを選択してください',
    time: '時間選択',
    time_tip: '時間範囲を指定できます。デフォルトはダッシュボード全体の時間範囲です',
    es: {
      field_key_msg: 'Field key は必須です',
    },
    prometheus: {
      query: 'クエリ文（PromQL）',
      maxDataPoints: {
        tip: '最大データポイント数、計算式: step = max((end - start) / maxDataPoints, minStep, safeStep)、safeStep = (end - start) / 11000',
        tip_2: '最大データポイント数、計算式: step = (end - start) / maxDataPoints',
      },
      minStep: {
        label: '最小ステップ',
        tip: '最小ステップ、計算式: step = max((end - start) / maxDataPoints, minStep, safeStep)、safeStep = (end - start) / 11000',
      },
      step: {
        tag_tip: '計算式: step = max((end - start) / maxDataPoints, minStep, safeStep)、safeStep = (end - start) / 11000',
      },
      instant: {
        label: 'インスタントクエリ',
        tip: 'インスタントクエリは、現在の時間点でのデータを取得します。時間範囲全体のデータを取得するには、このオプションをオフにしてください',
      },
    },
    expression_placeholder: '1つ以上のクエリに対して数学演算を行います。クエリを$<refId>で参照し、例えば$A、$B、$Cなどです。2つのスカラ値の合計:$A + $B > 10',
    expression_variables_tip: [
      '変数の使用方法',
      '${__interval}: 時間間隔（秒）, 例えば 15s、デフォルトは step',
      '${__interval_ms}: 時間間隔（ミリ秒）, 例えば 15000',
      '${__range}: 時間範囲（秒）, 例えば 3600s',
      '${__range_ms}: 時間範囲（ミリ秒）, 例えば 3600000',
      '${__rate_interval}: 時間間隔（秒）, ${__interval} * 4',
      '${__from}: 開始時間（ミリ秒）',
      '${__from_date_seconds}: 開始時間（秒）',
      '${__from_date_iso}: 開始時間, ISO 8601/RFC 3339',
      '上記の構文は ${__to} に適用されます',
    ].join('\n'),
    legend: '凡例 (Legend)',
    legendTip: '凡例名のオーバーライドまたはテンプレート、例えば{{hostname}}はhostnameラベルの値に置き換えられます',
    legendTip2: '凡例名のオーバーライドまたはテンプレート、例えば{{hostname}}はhostnameラベルの値に置き換えられます、現在は時系列データのみで有効です',
    options: 'クエリオプション',
    options_max_data_points: '最大データポイント数',
    options_max_data_points_tip: '最大データポイント数、計算式: step = max((end - start) / maxDataPoints, minStep, safeStep)、safeStep = (end - start) / 11000',
    options_time: '時間',
    options_time_tip: 'クエリのカスタム時間範囲を指定できます。空白のままにすると、ダッシュボードの時間範囲が使用されます',
    copy_query: 'クエリをコピー',
    mixed_datasource: 'データソース混在',
    hide_response: 'レスポンスを非表示',
  },
  migrate: {
    title: 'ダッシュボードの移行',
    close_and_dismiss: '閉じて今後表示しない',
    batch_migrate: '一括移行ページへ',
    migrate_current: '現在のダッシュボードを移行',
    desc_1: 'v6 ではグローバル Prometheus クラスター切替はサポートされません。新バージョンではチャートにデータソース変数を関連付けることで実現します。',
    desc_2: '移行ツールはデータソース変数を作成し、データソース未関連付けのチャートをすべて関連付けます。',
  },
  detail: {
    ai_analysis: 'AI 分析',
    datasource_empty: 'データソース情報がありません。まずデータソースを設定してください',
    invalidTimeRange: '無効な__fromと__toの値',
    invalidDatasource: '無効なデータソース',
    invalidPanelConfig: '無効なチャート設定',
    deletePanel_confirm: 'チャート {{name}} を削除してもよろしいですか？',
    invalidPanelType: '無効なチャートタイプ',
    fullscreen: {
      parameters: {
        tooltip: `組み込み URL パラメータ：
viewMode=fullscreen：全画面表示にします。
__show_header=true：全画面でヘッダーと時間選択を表示します。
__show_variables=true：全画面でダッシュボード変数を表示します。
__readonly=true：全画面を読み取り専用にし、編集、ドラッグ/リサイズ、移行通知を無効にします。
__disable_fullscreen_exit=true：「ESC で終了」のヒントと Esc による終了を無効にします。
__disable_variables=region,host：指定した名前の変数コントロールを無効にします。
__from=...&__to=...：グローバルな時間範囲を設定します。
__refresh=30：自動更新間隔を秒単位で設定します。
__timezone=Asia/Shanghai：タイムゾーンを設定します。
themeMode=light|dark：テーマを設定します。
__variable_value_fixed=true：ローカルストレージや選択肢の既定値で置き換えず、URL の変数値を保持します。`,
      },
      notification: {
        esc: '全画面モードを終了するにはESCキーを押してください',
        theme: 'テーマの切り替え',
      },
    },
    saved: '保存成功',
    expired: 'ダッシュボードが他のユーザーによって変更されています。衝突を避けるために、ダッシュボードを最新の設定とデータで更新してください',
    prompt: {
      title: '保存されていない変更があります',
      message: '変更を保存しますか？',
      cancelText: 'キャンセル',
      discardText: '放棄',
      okText: '保存',
    },
    importPanel: {
      invalidJSON: 'グラフ設定の JSON 形式が正しくありません',
      placeholder: 'グラフ設定の JSON を貼り付けてください',
    },
  },
  settings: {
    graphTooltip: {
      label: 'ツールチップ',
      tip: 'すべてのグラフのツールチップの動作を制御',
      default: 'デフォルト',
      sharedCrosshair: '共有十字線',
      sharedTooltip: '共有ツールチップ',
    },
    graphZoom: {
      label: 'ズームの動作',
      tip: 'すべてのグラフのズームの動作を制御',
      default: 'デフォルト',
      updateTimeRange: '時間範囲を更新',
    },
    hideHeader: {
      label: 'ダッシュボードのタイトルを非表示',
      tip: 'ダッシュボード詳細ページ上部のタイトルのみを非表示にします。',
    },
    save: '保存',
  },
  visualizations: {
    timeseries: '時系列グラフ',
    barchart: '棒グラフ',
    stat: '指標値',
    table: 'テーブル',
    tableNG: 'テーブル NG (Beta)',
    pie: '円グラフ',
    hexbin: '六角ビン',
    barGauge: 'ランキング',
    text: 'テキストカード',
    gauge: 'ゲージ',
    heatmap: 'ヒートマップ',
    iframe: '内蔵文書 (iframe)',
    aiButton: 'AI ボタン',
    row: 'グループ',
    importPanel: 'グラフをインポート',
  },
  calcs: {
    lastNotNull: '最後の非空値',
    last: '最後の値',
    firstNotNull: '最初の非空値',
    first: '最初の値',
    min: '最小値',
    max: '最大値',
    avg: '平均値',
    sum: '合計',
    count: '数',
    origin: '元の値',
    variance: '分散',
    stdDev: '標準偏差',
  },
  annotation: {
    add: '注釈を追加',
    edit: '注釈を編集',
    description: '説明',
    description_required: '説明を入力してください',
    tags: 'タグ',
    updated: '注釈が更新されました',
    deleted: '注釈が削除されました',
  },
  transformations: {
    filterFieldsByName: {
      title: 'Filter fields by name',
      desc: '各クエリ結果で選択したフィールドを保持または除外します。',
      include: '保持',
      exclude: '除外',
      fields: 'フィールド',
      placeholder: 'フィールド名を選択または入力。空欄ですべて表示',
    },
    organize: {
      title: 'フィールドの整理',
      desc: 'フィールドの並べ替え、非表示、名前変更を行います',
    },
    merge: {
      title: 'マージ',
      desc: '複数のテーブルを1つのテーブルにマージします',
    },
    joinByField: {
      title: 'Join by field',
      desc: '関連フィールドに基づいて複数のテーブルの行を結合します',
      mode: 'モード',
      byField: 'フィールド',
    },
    timeSeriesTable: {
      title: 'Time series to table',
      desc: '時系列データの各時点の値を1つの値に集計します',
      fieldName: 'フィールド',
      functions: '関数',
    },
    groupedAggregateTable: {
      title: 'Grouped aggregate table',
      desc: '1つ以上のフィールドでテーブルをグループ化し、他のフィールドを集計します',
      operation_map: {
        aggregate: '集計',
        groupby: 'グループ化',
      },
    },
  },
  add_transformation: 'データ変換を追加',
};

export default ja_JP;
