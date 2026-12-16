const zh_HK = {
  load_failed: '儀表盤載入失敗',
  title: '監控儀表盤',
  colorPicker: {
    colors: '內置顏色',
    custom: '自訂',
    transparent: '透明',
    text_color: '文字顏色',
    red: '紅色',
    orange: '橙色',
    yellow: '黃色',
    green: '綠色',
    blue: '藍色',
    purple: '紫色',
  },
  list: '儀表盤列表',
  save_builtin: {
    title: '儲存為內置儀表盤',
    tags: '標籤',
    collect_templates: '綁定採集模板',
    collect_templates_placeholder: '請選擇採集模板',
    collect_templates_no_permission: '暫無採集模板檢視權限',
    collect_templates_failed: '採集模板載入失敗',
    component: '目標組件',
    component_required: '請選擇目標組件',
    name_required: '請輸入儀表盤名稱',
    disabled_component: '{{name}}（未啟用）',
    components_load_failed: '組件載入失敗，請關閉後重試',
    no_components: '暫無可用組件，請先在模板中心建立組件',
    invalid_configs: '儀表盤配置解析失敗，無法儲存',
    failed: '儲存失敗，請重試',
    success: '已儲存為內置儀表盤',
  },
  back_icon_tip: '返回上一頁，沒有上一頁則返回儀表盤列表',
  back_icon_tip_is_built_in: '返回上一頁，沒有上一頁則返回模板中心',
  name: '儀表盤名稱',
  tags: '分類標籤',
  ident: '英文標識',
  ident_msg: '請輸入英文字母、數字、中劃線',
  search_placeholder: '儀表盤名稱、分類標籤',
  empty_guide: {
    title: '還沒有儀表盤',
    desc: '新建一個儀表盤，或從模板中心一鍵導入內置儀表盤。',
    from_template: '從模板中心導入',
  },
  refresh_tip: '刷新間隔小於 step({{num}}s) 將不會更新資料',
  refresh_btn: '刷新',
  share_btn: '分享',
  export_btn: '匯出（CSV）',
  clear_cache_btn: '清除缓存',
  clear_cache_btn_tip: '清除表格列寬缓存，刷新頁面後生效',
  inspect_btn: '排查',
  table_upgrade: {
    switch_title: '升級到 TableNG',
    switch_content: '是否自動遷移舊版 Table 的設定？',
    auto_upgrade: '自動升級',
    switch_only: '僅切換類型',
  },
  public: {
    name: '公開',
    unpublic: '未公開',
    public_cate: '類型',
    cate: {
      0: '匿名訪問',
      1: '登錄訪問',
      2: '授權訪問',
    },
    bgids: '授權業務組',
    theme_link: {
      dark: '暗色主題連結',
      light: '亮色主題連結',
    },
  },
  sharing_link: {
    title: '生成分享連結',
    title_anonymous: '生成分享連結（匿名訪問）',
    allow_anonymous: '允許不登入匿名訪問',
    expire_at: '有效期',
    theme: '主題',
    theme_default: '跟隨系統',
    theme_dark: '暗色',
    theme_light: '亮色',
    note: '備註',
    note_placeholder: '備註（必填），如：給客戶查看',
    generate: '生成連結',
    link: '分享連結',
    expire_time: '過期時間',
    expired: '已過期',
    create_by: '建立人',
    revoke: '註銷',
    revoke_confirm: '註銷後該連結立即失效，確認註銷？',
    revoked: '已註銷',
    anonymous_tip: '匿名連結在有效期內無需登入即可查看該儀表板，並可查詢其引用的數據源數據，請謹慎分享',
    recommend_tip: '匿名訪問透過下方連結實現：連結在有效期內可免登入查看該儀表板。長期公開可把有效期設為「年」',
    unit_hour: '小時',
    unit_day: '天',
    unit_month: '月',
    unit_year: '年',
    fetch_failed: '獲取分享連結列表失敗',
    generate_failed: '生成分享連結失敗',
    expire_out_of_range: '有效期超出可顯示範圍（等同於永不過期），建議註銷後重新產生',
    set_public_confirm_title: '同時把該儀表板設為「公開-匿名訪問」？',
    set_public_confirm_content:
      '分享連結一經產生即可免登入開啟該儀表板，其有效性與公開設定無關。若不同步公開設定，列表頁的「公開」欄不會顯示為匿名訪問，管理員將無從察覺該儀表板已有對外連結。確認後會先把公開設定儲存為「公開-匿名訪問」，再產生連結。',
    set_public_confirm_ok: '設為匿名訪問並產生',
    set_public_failed: '儲存公開設定失敗，未產生分享連結',
    revoke_failed: '註銷分享連結失敗',
    config_load_failed: '儀表板配置讀取失敗，暫時無法設定匿名訪問，請關閉後重試',
    revoke_all_confirm_title: '註銷全部匿名分享連結？',
    revoke_all_confirm_content:
      '該儀表板還有 {{num}} 條在有效期內的匿名分享連結。連結的有效性與公開設定無關，改成目前類型後它們依然可以免登入打開該儀表板。確認後將註銷該儀表板下的全部分享連結並儲存設定，註銷不可復原。',
    revoke_all_ok: '註銷並儲存',
    revoke_all_check_failed: '未能確認該儀表板是否還有匿名分享連結，公開設定已儲存；請打開分享連結彈窗手動確認',
  },
  default_filter: {
    title: '預置篩選',
    public: '公開儀表盤',
    all: '所屬業務組儀表盤',
    all_tip: '此選項會顯示您所在業務群組下關聯的所有儀表盤',
  },
  create_title: '創建儀表盤',
  edit_title: '編輯儀表盤',
  add_panel: '新增圖表',
  cluster: '叢集',
  full_screen: '全屏',
  exit_full_screen: '退出全屏',
  copyPanelTip: '圖表配置已複製。單擊 "添加圖表" > "粘貼圖表" 粘貼配置 JSON 來創建圖表',
  batch: {
    import: '導入夜鶯儀表盤 JSON',
    label: '儀表盤 JSON',
    import_grafana: '匯入 Grafana 儀表盤（不推薦）',
    import_grafana_tip: '只支援導入 Prometheus 類型資料來源的儀表盤，以及夜鶯支援的圖表類型和功能 <a>問題反饋</a>',
    import_grafana_url: 'Grafana 儀表盤地址（建議）',
    import_kibana: '導入 Kibana 儀表盤',
    import_kibana_tip: '貼上或選擇 Kibana Saved Objects 導出的 NDJSON。面板數據源是名為 datasource 的 Elasticsearch 變量，導入後可以切換。',
    import_kibana_file: 'NDJSON 文件',
    import_kibana_ndjson: 'NDJSON',
    import_kibana_default_datasource: '默認數據源編號',
    import_kibana_default_datasource_tip: '只作為數據源變量的默認值。留空時打開儀表盤會選中第一個 Elasticsearch 數據源。',
    import_kibana_panels: '面板',
    import_kibana_warnings: '轉換說明',
    import_grafana_url_label: 'Grafana 儀表盤地址',
    show_time_picker: '顯示時間選擇器',
    show_time_picker_tip: '部分 Grafana 版本在開啟大屏模式後不會顯示時間選擇器，可開啟此選項，使用本系統的時間選擇器。',
    noSelected: '請選擇儀表盤',
    import_grafana_report: {
      title: '轉換報告',
      panels: '面板',
      targets: '查詢目標',
      variables: '變數',
      dropped: '丟棄',
      unsupported: '不支援項',
      unsupported_empty: '未發現不支援配置',
      ledger: '遷移台帳',
      schema: 'schema 版本',
      status: '狀態',
      version: '版本',
      reason: '原因',
      scope: '範圍',
      path: '路徑',
      action: '處理',
      confirm: '確認匯入',
      back: '返回修改',
      copy: '複製 Markdown 報告',
      copied: '報告已複製',
      convert_error: '轉換失敗',
      save_error: '儲存失敗',
    },
    import_builtin: '匯入內置儀表盤',
    import_builtin_board: '內置儀表盤',
    clone: {
      name: '名稱',
      result: '結果',
      errmsg: '錯誤信息',
    },
  },
  link: {
    title: '儀表盤連結',
    name: '連結名稱',
    url: '連結地址',
    isNewBlank: '是否新視窗開啟',
    dashboardIds_placeholder: '請選擇儀表盤',
  },
  var: {
    reference_delete_title: '刪除變數 {{name}}？',
    reference_delete_content: '此變數仍被 {{total}} 處設定引用。刪除後不會自動修改這些設定，相關查詢或連結可能無法正常運作。仍要刪除嗎？',
    reference_delete_confirm: '仍然刪除',
    rename_reference_title: '變數 {{name}} 有引用',
    rename_reference_content:
      '此變數目前被 {{total}} 處設定引用。將其改名為「{{newName}}」時，是否同時更新這些引用？若只修改變數名稱，原有引用不會自動修改，相關查詢或連結可能無法正常運作。',
    rename_reference_update: '改名並更新 {{total}} 處引用',
    rename_reference_only: '僅修改變數名稱',
    rename_reference_back: '返回編輯',
    references_renamed: '已更新 {{total}} 處變數引用',
    vars: '變數',
    btn: '新增變數',
    title: {
      list: '變數列表',
      add: '新增變數',
      edit: '編輯變數',
    },
    name: '變數名稱',
    name_msg: '僅支援數字和字元下劃線',
    name_repeat_msg: '變數名稱已存在',
    label: '顯示名稱',
    type: '變數類型',
    type_map: {
      query: '查詢 (Query)',
      custom: '自定義 (Custom)',
      textbox: '文本框 (Text box)',
      constant: '常量 (Constant)',
      datasource: '數據源 (Datasource)',
      datasourceIdentifier: '數據源標識 (Datasource identifier)',
      hostIdent: '主機標識 (Host ident)',
    },
    hide: '隱藏變數',
    hide_map: {
      yes: '是',
      no: '否',
    },
    definition: '變數定義',
    definition_msg1: '請輸入變數定義',
    definition_msg2: '變數定義必須是合法的JSON',
    reg: '正則',
    reg_tip: '可選，可通過正則來過濾可選項。這裡是填寫的<a>正規表示式字面量</a>，其由包含在斜線之間的模式組成',
    reg_tip2: '如果您想要提取選項中的一部分，<a>命名捕獲組可用於分隔顯示文本和值</a>',
    reg_object_tip: '選項有獨立顯示名稱時，正則匹配實際值；普通匹配保留名稱和值，命名捕獲組 text/value 僅覆蓋對應欄位。',
    multi: '多選',
    allOption: '包含全選',
    allValue: '自定義全選值',
    width: '寬度',
    width_tip: '設置變數選擇框的寬度，留空則使用默認寬度 180px',
    textbox: {
      defaultValue: '預設值',
      defaultValue_tip: '可選，僅作為初次加載時的默認值',
    },
    custom: {
      definition: '逗號分割的自定義值',
    },
    constant: {
      definition: '常量值',
      defaultValue_tip: '定義一個隱藏的常量值',
    },
    datasource: {
      definition: '數據源類型',
      defaultValue: '預設值',
      regex: '數據源過濾',
      regex_tip: '可選，可通過正則來過濾可選項。這裡是填寫的<a>正規表示式字面量</a>，其由包含在斜線之間的模式組成',
    },
    hostIdent: {
      invalid: '機器標識需要授權訪問，儀表盤在匿名模式下會導致訪問失敗',
      invalid2: '儀表盤已配置機器識別變量，無法匿名訪問',
    },
    help_tip: `
      變數使用說明
      <1/>
      \${variable_name}: 儀表盤變數值
      <1/>
      \${__field.name}: 圖例的名稱
      <1/>
      \${__field.value}: 圖例的數值
      <1/>
      \${__field.labels.X}: 標籤值
      <1/>
      \${__field.labels.__name__}: 指標名
      <1/>
      \${__interval}: 時間間隔（秒）, 例如 15s
      <1 />
      \${__interval_ms}: 時間間隔（毫秒）, 例如 15000
      <1 />
      \${__range}: 時間範圍（秒）, 例如 3600s
      <1 />
      \${__range_ms}: 時間範圍（毫秒）, 例如 3600000
      <1 />
      \${__rate_interval}: 時間間隔（秒）, __interval * 4
      <1/>
       \${__from}: 起始時間（毫秒）
      <1/>
      \${__from_date_seconds}: 起始時間（秒）
      <1/>
      \${__from_date_iso}: 起始時間, ISO 8601/RFC 3339
      <1 />
      上面語法適用於 \${__to}
    `,
    help_tip_table_ng: `
      變數使用說明
      <br />
      \${variable_name}: 儀表盤變數值
      <br />
      \${__row.column_name}: 行數據的某一列值
      <br />
      \${__interval}: 時間間隔（秒）, 例如 15s
      <br />
      \${__interval_ms}: 時間間隔（毫秒）, 例如 15000ms
      <br />
      \${__range}: 時間範圍（秒）, 例如 3600s
      <br />
      \${__range_ms}: 時間範圍（毫秒）, 例如 3600000ms
      <br />
      \${__rate_interval}: 時間間隔（秒）, __interval * 4
      <br />
       \${__from}: 起始時間（毫秒）
      <br />
      \${__from_date_seconds}: 起始時間（秒）
      <br />
      \${__from_date_iso}: 起始時間, ISO 8601/RFC 3339
      <br />
      上面語法適用於 \${__to}
    `,
  },
  row: {
    repeat: '按變數重複',
    repeat_tip: '為每個選取的變數值產生一個分組，副本僅支援展開和摺疊。',
    edit_title: '編輯分組',
    delete_title: '刪除分組',
    name: '分組名稱',
    delete_confirm: '確認刪除分組嗎？',
    cancel: '取消',
    ok: '刪除分組和圖表',
    ok2: '僅刪除分組',
    panels: '{{count}} 張圖表',
    panels_plural: '{{count}} 張圖表',
  },
  panel: {
    title: {
      add: '新增圖表',
      edit: '編輯圖表',
    },
    base: {
      title: '面板配置',
      name: '標題',
      name_tip: '表格類型的圖表必須設定標題，否則面板編輯會跟表格表頭衝突',
      link: {
        label: '連結',
        label_tip: `
          變數使用說明<br />
          \${variable_name}: 儀表盤變數值
        `,
        btn: '新增',
        name: '連結名稱',
        name_msg: '請輸入連結名稱',
        url: '連結地址',
        url_msg: '請輸入連結地址',
        isNewBlank: '是否新視窗開啟',
      },
      description: '備註',
      repeatOptions: {
        title: '圖表重複',
        byVariable: '變量',
        byVariableTip: '根據變量的值來重複圖表',
        maxPerRow: '每行最多顯示',
      },
    },
    options: {
      legend: {
        displayMode: {
          label: '顯示模式',
          table: '表格',
          list: '列表',
          hidden: '隱藏',
        },
        placement: '位置',
        max: '最大值',
        min: '最小值',
        avg: '平均值',
        sum: '彙總值',
        last: '當前值',
        variance: '方差',
        stdDev: '標準差',
        series: '序列',
        seriesFilter: '篩選序列',
        columns: '顯示列',
        none: '無',
        behaviour: {
          label: '點擊觸發的行為',
          showItem: '显示项目',
          hideItem: '隐藏项目',
        },
        selectMode: {
          label: '選擇模式',
          single: '單選',
          multiple: '多選',
        },
        heightInPercentage: '高度百分比',
        sortBy: '排序列',
        sortBy_tip: '選擇按哪個統計列排序，不選則不排序',
        sortDir: '排序方向',
        sortDirAsc: '升序',
        sortDirDesc: '降序',
        heightInPercentage_tip: 'Legend 高度佔據面板的最大高度百分比，最小值為 20%，最大值為 80%',
        widthInPercentage: '寬度百分比',
        widthInPercentage_tip: 'Legend 寬度佔據面板的最大寬度百分比，最小值為 20%，最大值為 80%',
      },
      thresholds: {
        title: '閾值',
        btn: '新增閾值',
        mode: {
          label: '閾值模式',
          tip: '百分比模式計算公式 Y軸最小值 + (Y軸最大值 - Y軸最小值) * (百分比值 / 100)',
          absolute: '絕對值',
          percentage: '百分比',
        },
      },
      thresholdsStyle: {
        label: '閾值樣式',
        off: '關閉',
        line: '線條',
        dashed: '虛線',
        'line+area': '線條+區域',
        'dashed+area': '虛線+區域',
      },
      tooltip: {
        mode: '模式',
        sort: '排序',
      },
      valueMappings: {
        title: '值對映',
        btn: '新增',
        type: '條件',
        type_tip: `
          <0>範圍值預設值： from=-Infinity; to=Infinity </0>
          <1>特殊值 Null 說明： 匹配值為 null 或 undefined 或 no data</1>
        `,
        type_map: {
          special: '固定值(數值)',
          textValue: '固定值(文字值)',
          range: '範圍值',
          specialValue: '特殊值',
        },
        value_placeholder: '精確匹配的值',
        text: '顯示文字',
        text_placeholder: '可選',
        color: '顏色',
        operations: '操作',
      },
      colors: {
        name: '顏色設置',
        scheme: '顏色方案',
        reverse: '反轉顏色',
      },
      links: {
        label: '連結',
        add_btn: '添加連結',
        edit_btn: '編輯連結',
        title: '連結標題',
        title_required: '連結標題不能為空',
        url: '連結地址',
        url_required: '連結地址不能為空',
        target_blank: '新視窗打開',
      },
    },
    standardOptions: {
      title: '高階設定',
      unit: '單位',
      unit_tip: `
        <0>預設使用 SI short（SI 前綴自動縮放，1000 進位）；如不需要，可選擇 none 關閉</0>
        <1>Data(SI): 基數為 1000, 單位為 B、kB、MB、GB、TB、PB、EB、ZB、YB</1>
        <2>Data(IEC): 基數為 1024, 單位為 B、KiB、MiB、GiB、TiB、PiB、EiB、ZiB、YiB</2>
        <3>bits: b</3>
        <4>bytes: B</4>
      `,
      datetime: '時間格式化',
      min: '最小值',
      max: '最大值',
      decimals: '小數位數',
      displayName: '顯示名稱',
      displayName_tip: '自定義顯示名稱',
    },
    overrides: {
      columnWidth: '欄寬',
      matcher: {
        id: '匹配類型',
        byFrameRefID: {
          option: '根據查詢條件名稱',
          name: '查詢條件名稱',
        },
        byName: {
          option: '根據字段名',
          name: '字段名',
        },
      },
    },
    custom: {
      title: '圖表樣式',
      calc: '取值計算',
      calc_tip: '時序資料需要對所有時間點資料做取值計算，非時序資料忽略此設置',
      maxValue: '最大值',
      baseColor: '基礎顏色',
      serieWidth: '名稱寬度',
      sortOrder: '排序',
      textMode: '顯示內容',
      valueAndName: '值和名稱',
      value: '值',
      name: '名稱',
      gauge: {
        style: '樣式',
        style_arc: '半圓弧',
        style_circle: '圓環',
        barStyle: '值條形態',
        barStyle_flat: '平直',
        barStyle_rounded: '圓角',
        textMode_none: '無文字',
        orientation: '佈局方向',
        orientation_auto: '自動',
        orientation_horizontal: '水平排列',
        orientation_vertical: '垂直排列',
        barWidthFactor: '值條寬度係數',
        segments: '分段數',
        segmentSpacing: '分段間距',
        neutralValue: '中性值',
        neutralValue_tip: '未設定時從最小值開始填充',
        gradient: '漸變',
        showThresholds: '顯示閾值帶',
        barGlow: '值條發光',
        centerGlow: '中心發光',
        showLabels: '顯示標籤',
        showSparkline: '顯示趨勢線',
      },
      background: '背景',
      colorMode: '顏色模式',
      valueField: '值字段',
      valueField_tip: 'Value 是保留關鍵字，作為時序資料取值計算後的字段名',
      valueField_tip2: '需選擇值為數值類型的字段',
      nameField: '名稱字段',
      nameField_tip: '以名稱欄位的值作為系列的名稱',
      colSpan: '每行最多顯示',
      colSpanTip: '即將廢棄，選擇"自動"選項將使用下方的佈局方向設置',
      colSpanAuto: '自動',
      textSize: {
        title: '標題字型大小',
        value: '值字型大小',
      },
      colorRange: '顏色',
      reverseColorOrder: '反轉顏色',
      colorDomainAuto: '自動 min/max 值',
      colorDomainAuto_tip: '預設自動從 series 裏面取 min max 值',
      fontBackground: '文字背景色',
      detailName: '連結名稱',
      detailUrl: '連結地址',
      stat: {
        graphMode: '圖表模式',
        none: '無',
        area: '迷你圖',
        orientation: '佈局方向',
        orientationTip: '選擇"自動"選項將根據圖表類型自動選擇佈局方向',
        orientationValueMap: {
          auto: '自動',
          vertical: '垂直',
          horizontal: '水平',
        },
      },
      pie: {
        countOfValueField: '值字段計數',
        countOfValueField_tip: '開啟後，將根據 "值欄位" 的值進行計數，否則依序 "值欄位" 的值會作為資料顯示',
        legengPosition: '圖例位置',
        max: '最多展示塊數',
        max_tip: '超過的塊數則合併展示為其他',
        donut: '環圖模式',
        labelWithName: 'Label 是否包含名稱',
        labelWithValue: 'Label 顯示指標值',
        detailName: '連結名稱',
        detailUrl: '連結地址',
      },
      table: {
        displayMode: '顯示模式',
        showHeader: '顯示表頭',
        seriesToRows: '每行展示 serie 的值',
        labelsOfSeriesToRows: '每行展示 labels 的值',
        labelValuesToRows: '每行展示指定聚合維度的值',
        columns: '顯示列',
        aggrDimension: '顯示維度',
        sortColumn: '預設排序列',
        sortOrder: '預設排序',
        link: {
          mode: '連結模式',
          cellLink: '單元格連結',
          appendLinkColumn: '追加連結列',
        },
        tableLayout: {
          label: '表格佈局',
          label_tip: '固定佈局下列預設寬度根據列數量等分不會產生橫向捲軸。自動佈局下列預設最大寬度為 150px 表格內容可能會溢位進而產生橫向捲軸。',
          auto: '自動',
          fixed: '固定',
        },
        nowrap: '單元格不換行',
        organizeFields: '組織字段',
        colorMode_tip: '顏色模式是針對 "值欄位" 的顏色設定。值模式下顏色作用於值文字；背景模式下顏色作用於欄位所在儲存格背景色。',
        pageLimit: '每頁顯示行數',
      },
      tableNG: {
        enablePagination: '啟用分頁',
        showHeader: '顯示表頭',
        filterable: '可篩選',
        sortColumn: '預設排序列',
        sortOrder: '預設排序',
        enableRowDetail: '啟用行詳情',
        enableRowDetail_tip: '開啟後，表格首列將顯示詳情圖標。點擊圖標可在右側抽屜中查看該行的完整字段和值，並支持整行或字段複製。',
        rowDetail: {
          triggerTip: '查看行詳情',
          title: '詳情',
          tableTab: '表格',
          jsonTab: 'JSON',
          field: '字段',
          value: '值',
          copyRow: '複製整行',
          copyFieldAndValue: '複製字段和值',
          copyFieldValue: '複製字段值',
        },
        cellOptions: {
          type: {
            label: '單元格類型',
            options: {
              none: '無',
              'color-text': '顏色文字',
              'color-background': '顏色背景',
              gauge: '量表 (Gauge)',
            },
          },
          wrapText: '文本換行',
          wrapText_tip: '開啟後，單元格文本會自動換行，並且行高會根據文本行數自動調整，如果行數據量較大會影響性能',
          'color-background': {
            mode: {
              label: '顏色模式',
              options: {
                basic: '基礎',
                gradient: '漸變',
              },
            },
          },
          gauge: {
            mode: {
              label: '模式',
              options: {
                basic: '基礎',
                gradient: '漸變',
                lcd: 'LCD',
              },
            },
            valueDisplayMode: {
              label: '數值顯示',
              options: {
                color: '顏色',
                text: '文本',
                hidden: '隱藏',
              },
            },
          },
        },
      },
      text: {
        textColor: '文字顏色',
        textDarkColor: '暗黑文字顏色',
        bgColor: '背景顏色',
        textSize: '文字大小',
        justifyContent: {
          name: '水平對齊',
          unset: '不設定',
          flexStart: '左對齊',
          center: '居中',
          flexEnd: '右對齊',
        },
        alignItems: {
          name: '垂直對齊',
          unset: '不設定',
          flexStart: '頂部對齊',
          center: '居中',
          flexEnd: '底部對齊',
        },
        content: '內容',
        content_placeholder: '支援 Markdown 和 HTML',
        content_tip: `
          <0>預設簡單模式，可通過上方設定簡單配置卡片樣式</0>
          <1>支援 Markdown 和 HTML</1>
          <2>如輸入 Markdown 或 HTML 建議關閉上方的對齊設定</2>
        `,
      },
      timeseries: {
        drawStyle: '繪製模式',
        lineInterpolation: '線條插值',
        spanNulls: '連線空值',
        spanNulls_0: '關閉',
        spanNulls_1: '開啟',
        lineWidth: '曲線寬度',
        fillOpacity: '透明度',
        gradientMode: '漸變',
        gradientMode_opacity: '開啟',
        gradientMode_none: '關閉',
        stack: '堆疊',
        stack_normal: '開啟',
        stack_off: '關閉',
        yAxis: {
          title: 'Y軸設定',
          rightYAxis: {
            label: '右側Y軸顯示',
            normal: '開啟',
            off: '關閉',
          },
        },
        showPoints: '點顯示',
        showPoints_always: '顯示',
        showPoints_none: '不顯示',
        pointSize: '點大小',
        barAlignment: '柱形相對時間點對齊',
        barAlignment_before: '之前',
        barAlignment_center: '置中',
        barAlignment_after: '之後',
        barWidthFactor: '柱寬係數',
        barWidthFactor_tip: '控制柱子佔用時間桶寬度的比例。1 表示填滿整個時間桶；0.6 表示佔用 60%，其餘作為間隔。',
      },
      iframe: {
        src: 'iframe 地址',
      },
      aiButton: {
        style: '按鈕樣式',
        style_capsule: '膠囊',
        style_icon: '圖標',
        style_antd: 'Ant Design',
        text: '按鈕文字',
        text_tip: '選擇圖標樣式時，作為圖標懸浮提示文字；其他樣式時，顯示在按鈕上。',
        text_placeholder: '為空時顯示 {{name}}',
        type: '按鈕類型',
        prompt: '提示詞',
        prompt_variables_title: '變數使用說明',
        prompt_variables_tip: [
          '${variable_name}: 儀表盤變數值',
          '${__interval}: 時間間隔（秒）, 例如 15s，預設為 step',
          '${__interval_ms}: 時間間隔（毫秒）, 例如 15000',
          '${__range}: 時間範圍（秒）, 例如 3600s',
          '${__range_ms}: 時間範圍（毫秒）, 例如 3600000',
          '${__rate_interval}: 時間間隔（秒）, __interval * 4',
          '${__from}: 起始時間（毫秒）',
          '${__from_date_seconds}: 起始時間（秒）',
          '${__from_date_iso}: 起始時間, ISO 8601/RFC 3339',
          '${__from_date_local}: 起始時間 (瀏覽器本地時區), YYYY-MM-DD HH:mm:ss',
          '上面語法適用於 ${__to}',
        ].join('\n'),
        size: '按鈕尺寸',
        size_small: '小',
        size_middle: '中',
        size_large: '大',
        autoExecute: '立即執行',
        reuseConversation: '重用目前對話',
      },
      heatmap: {
        xAxisField: 'X軸',
        yAxisField: 'Y軸',
        valueField: '數值列',
      },
      barchart: {
        xAxisField: 'X轴',
        yAxisField: 'Y轴',
        colorField: '颜色字段',
        barMaxWidth: '條形最大寬度',
        colorField_tip: 'Name 是保留關鍵字，序列名值的欄位名稱',
      },
      barGauge: {
        topn: '最多排名',
        combine_other: '其他',
        combine_other_tip: '超過最多排名的數據將合併為其他',
        otherPosition: {
          label: '其他項目位置',
          tip: '其他項目的位置，可選項在最前或最後',
          options: {
            none: '預設',
            top: '最前',
            bottom: '最後',
          },
        },
        displayMode: '顯示模式',
        namePlacement: {
          label: '名稱位置',
          options: {
            auto: '自動',
            top: '頂部',
            bottom: '底部',
            left: '左側',
            hidden: '隱藏',
          },
        },
        sizing: {
          label: '條尺寸',
          options: {
            auto: '自動',
            manual: '手動',
          },
        },
        minVizWidth: '最小寬度',
        minVizHeight: '最小高度',
        maxVizHeight: '最大高度',
        valueMode: {
          label: '值模式',
          color: '顯示',
          text: '文字色',
          hidden: '隱藏',
        },
      },
    },
    inspect: {
      title: '排查',
      query: '查詢',
      json: '圖表配置',
    },
  },
  export: {
    copy: '複製 JSON 內容到剪貼簿',
  },
  query: {
    title: '查詢條件',
    add_query_btn: '添加查詢條件',
    add_expression_btn: '添加查詢表達式',
    transform: '資料轉換',
    datasource_placeholder: '請選擇數據源',
    datasource_msg: '請選擇數據源',
    time: '時間選擇',
    time_tip: '可指定時間範圍，預設為儀表盤全域性時間範圍',
    es: {
      field_key_msg: '必須填寫 field key',
    },
    prometheus: {
      query: '查詢語句 (PromQL)',
      maxDataPoints: {
        tip: '每條曲線最多的點數，默認為面板寬度（新增時默認為 240），計算 step = (end - start) / maxDataPoints',
        tip_2: '每條曲線最多的點數，默認為面板寬度，計算 step = (end - start) / maxDataPoints',
      },
      minStep: {
        label: '最小步长 (Min step)',
        tip: '最小步长，默認為 15，計算 step = max(step, minStep, safeStep)，safeStep = (end - start) / 11000',
      },
      step: {
        tag_tip: '計算 step = max((end - start) / maxDataPoints, minStep, safeStep), safeStep = (end - start) / 11000',
      },
      instant: {
        label: '即時查詢 (Instant)',
        tip: '查詢 "結束" 時間點的數據，只有一個時間點值',
      },
    },
    expression_placeholder: '對一個或多個查詢進行數學運算。您透過 $<refId> 引用查詢，即 $A、$B、$C 等。兩個標量值的總和：$A + $B > 10',
    expression_variables_tip: [
      '變數使用說明',
      '${__interval}: 時間間隔（秒）, 例如 15s，預設為 step',
      '${__interval_ms}: 時間間隔（毫秒）, 例如 15000',
      '${__range}: 時間範圍（秒）, 例如 3600s',
      '${__range_ms}: 時間範圍（毫秒）, 例如 3600000',
      '${__rate_interval}: 時間間隔（秒）, __interval * 4',
      '${__from}: 起始時間（毫秒）',
      '${__from_date_seconds}: 起始時間（秒）',
      '${__from_date_iso}: 起始時間, ISO 8601/RFC 3339',
      '上面語法適用於 ${__to}',
    ].join('\n'),
    legend: '圖例 (Legend)',
    legendTip: '圖例名稱的覆寫或模板，例如 {{hostname}} 將替換為 hostname 標籤的值',
    legendTip2: '圖例名稱的覆寫或模板，例如 {{hostname}} 將替換為 hostname 標籤的值，目前只在時序資料下生效',
    options: '查詢選項',
    options_max_data_points: '最大數據點',
    options_max_data_points_tip: '每條曲線最多的點數，默認為面板寬度（新增時默認為 240），計算 step = (end - start) / maxDataPoints',
    options_time: '查詢時間範圍',
    options_time_tip: '可指定時間範圍，預設為儀表盤全域性時間範圍',
    copy_query: '複製查詢',
    mixed_datasource: '混用資料來源',
    hide_response: '隱藏響應數據',
  },
  migrate: {
    title: '遷移大盤',
    close_and_dismiss: '關閉並不再提示',
    batch_migrate: '前往批量遷移大盤',
    migrate_current: '遷移當前大盤',
    desc_1: 'v6 版本將不再支持全局 Prometheus 集群切換，新版本可通過圖表關聯數據源變量來實現該能力。',
    desc_2: '遷移工具會創建數據源變量以及關聯所有未關聯數據源的圖表。',
  },
  detail: {
    ai_analysis: 'AI 分析',
    datasource_empty: '沒有數據源資訊，請先配置數據源',
    invalidTimeRange: '無效的 __from 和 __to 值',
    invalidDatasource: '無效的數據源',
    invalidPanelConfig: '無效的圖表配置',
    deletePanel_confirm: '是否刪除圖表：{{name}}',
    invalidPanelType: '無效的圖表類型',
    fullscreen: {
      parameters: {
        tooltip: `內建 URL 參數：
viewMode=fullscreen：進入全螢幕展示。
__show_header=true：全螢幕時顯示標題列和時間選擇器。
__show_variables=true：全螢幕時顯示變數區域。
__readonly=true：全螢幕唯讀，停用編輯、拖曳/縮放與遷移提示。
__disable_fullscreen_exit=true：關閉「按 ESC 退出」提示和 Esc 退出。
__disable_variables=region,host：停用指定名稱的變數控制項。
__from=...&__to=...：設定全域時間範圍。
__refresh=30：設定自動重新整理週期（秒）。
__timezone=Asia/Shanghai：設定時區。
themeMode=light|dark：設定主題。
__variable_value_fixed=true：固定 URL 中的變數值，不使用本機快取或候選預設值覆蓋。`,
      },
      notification: {
        esc: '按 ESC 鍵退出全螢幕模式',
        theme: '主題模式',
      },
    },
    saved: '保存成功',
    expired: '儀表盤已經被別人修改，為避免相互覆蓋，請刷新儀表盤查看最新配置和數據',
    prompt: {
      title: '有更改未儲存',
      message: '您想儲存變更嗎？',
      cancelText: '取消',
      discardText: '放棄',
      okText: '儲存',
    },
    importPanel: {
      invalidJSON: '圖表配置 JSON 格式不正確',
      placeholder: '請粘貼圖表配置 JSON，可以從圖表面板右上角更多操作中點擊 "拷貝" 來獲取圖表配置 JSON',
    },
  },
  settings: {
    graphTooltip: {
      label: '圖表提示信息 (Tooltip)',
      tip: '控制所有圖表的提示資訊 (Tooltip) 行為',
      default: '默認',
      sharedCrosshair: '共享十字線',
      sharedTooltip: '共享提示信息 (Tooltip)',
    },
    graphZoom: {
      label: '縮放方式',
      tip: '控制所有圖表的縮放行為',
      default: '默认',
      updateTimeRange: '更新時間範圍',
    },
    hideHeader: {
      label: '隱藏儀表盤標題',
      tip: '開啟後，僅隱藏儀表盤詳情頁頂部的標題。',
    },
    save: '儲存儀表盤',
  },
  visualizations: {
    timeseries: '時序圖',
    barchart: '棒形圖',
    stat: '指標圖',
    table: '表格',
    tableNG: '表格 NG (Beta)',
    pie: '餅圖',
    hexbin: '蜂窩圖',
    barGauge: '排行榜',
    text: '文本卡片',
    gauge: '儀表圖',
    heatmap: '色塊圖',
    iframe: '內嵌文檔 (iframe)',
    aiButton: 'AI 按鈕',
    row: '分組',
    importPanel: '粘貼圖表',
  },
  calcs: {
    lastNotNull: '最後一個非空值',
    last: '最後一個值',
    firstNotNull: '第一個非空值',
    first: '第一個值',
    min: '最小值',
    max: '最大值',
    avg: '平均值',
    sum: '總和',
    count: '數量',
    origin: '原始值',
    variance: '方差',
    stdDev: '標準差',
  },
  annotation: {
    add: '新增注釋',
    edit: '編輯注釋',
    description: '描述',
    description_required: '描述不能為空',
    tags: '標籤',
    updated: '注釋已更新',
    deleted: '注釋已刪除',
  },
  transformations: {
    filterFieldsByName: {
      title: 'Filter fields by name',
      desc: '為每個查詢結果保留或排除選取的欄位。',
      include: '保留',
      exclude: '排除',
      fields: '欄位',
      placeholder: '選取或輸入欄位名稱，留空顯示所有欄位',
    },
    organize: {
      title: '整理字段',
      desc: '重新排序、隱藏或重命名字段',
    },
    merge: {
      title: '合併',
      desc: '將多個表合併為一個表',
    },
    joinByField: {
      title: 'Join by field',
      desc: '根據相關字段合併多個表的行',
      mode: '模式',
      byField: '字段',
    },
    timeSeriesTable: {
      title: 'Time series to table',
      desc: '將時序數據的每個時間點的值合併計算為一個值',
      fieldName: '字段',
      functions: '方法',
    },
    groupedAggregateTable: {
      title: 'Grouped aggregate table',
      desc: '將表按一個或多個字段分組，並對其他字段進行聚合計算',
      operation_map: {
        aggregate: '計算',
        groupby: '分組',
      },
    },
  },
  add_transformation: '添加數據轉換',
};

export default zh_HK;
