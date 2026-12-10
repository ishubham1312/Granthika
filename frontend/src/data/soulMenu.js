// Granthika menu tree.//// Every entry below mirrors a menu resource key in the installed Granthika client// (SOULLanguageLib.dll, keys mn_* and menu_*). Labels, order and nesting are the// ones the installed client shows. `form` names the SOUL window whose field// inventory is available in ./soulForms.js; `panel` names the clone panel that// implements the option.

export const SOUL_MENU = {
  acquisition: [
    {
      value: "suggestions",
      label: "Suggestions",
      items: [
        {
          value: "request",
          label: "Request (A)",
          form: "acq_suggestions_req",
          panel: "request",
        },
        {
          value: "gratis",
          label: "Gratis Item (A)",
          form: "acq_suggestions_gratisitems",
          panel: "gratis",
        },
        {
          value: "select",
          label: "Select for Approval (A)",
          form: "acq_suggestions_selectforapproval",
          panel: "select",
        },
        {
          value: "approval",
          label: "Approval Process (A)",
          form: "acq_suggestions_approvalprocess",
          panel: "approval",
        },
        {
          value: "direct",
          label: "Direct Approval (A)",
          form: "acq_suggestions_directapproval",
          panel: "direct",
        },
        {
          value: "rejected",
          label: "Export And Delete Rejected (A)",
          form: "acq_suggestions_expanddeletereject",
          panel: "rejected",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "letterofapproval",
              label: "Letter of Approval (A)",
              form: "acq_suggestions_letterofapproval",
            },
            {
              value: "requestlisting",
              label: "Request Listing (A)",
              form: "acq_suggestions_requestlisting",
            },
          ],
        },
      ],
    },
    {
      value: "orders",
      label: "Orders",
      items: [
        {
          value: "new",
          label: "New Order (A)",
          form: "acq_orders_neworder",
          panel: "new",
        },
        {
          value: "cancel",
          label: "Cancel Order (A)",
          form: "acq_orders_cancelorder",
          panel: "cancel",
        },
        {
          value: "direct",
          label: "Direct Order (A)",
          form: "acq_orders_directorder",
          panel: "direct",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "purchaseorder",
              label: "Purchase Order (A)",
              form: "acq_orders_purchaseorder",
            },
            {
              value: "reminderletter",
              label: "Reminder Letter (A)",
              form: "acq_orders_reminderletter",
            },
            {
              value: "orderreport",
              label: "Order Report (A)",
              form: "acq_orders_orderreport",
            },
          ],
        },
      ],
    },
    {
      value: "accessioning",
      label: "Accessioning",
      items: [
        {
          value: "receive",
          label: "Receive Orders (A)",
          form: "acq_accessioning_receiveorder",
          panel: "receive",
        },
        {
          value: "items",
          label: "Accessioning of Items (A)",
          form: "acq_accessioning_accessioningofitems",
          panel: "items",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "accreport",
              label: "Accession Report (A)",
              form: "acq_accessioning_accessionreport",
            },
            {
              value: "barcode",
              label: "Barcode (A)",
              form: "acq_accessioning_barcode",
            },
          ],
        },
      ],
    },
    {
      value: "payment",
      label: "Payment",
      items: [
        {
          value: "invoice",
          label: "Invoice Process (A)",
          form: "acq_payment_invoiceprocess",
          panel: "invoice",
        },
        {
          value: "pay",
          label: "Payment Process (A)",
          form: "acq_payment_paymentprocess",
          panel: "pay",
        },
        {
          value: "forward",
          label: "Forwarding to Account (A)",
          form: "acq_payment_forwardingtoaccount",
          panel: "forward",
        },
        {
          value: "refund",
          label: "Refund Process (A)",
          form: "acq_payment_refundprocess",
          panel: "refund",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "forwardreport",
              label: "Forwarding to Account",
              form: "acq_payment_forwardingtoaccount",
            },
            {
              value: "invoiceregister",
              label: "Invoice Register (A)",
              form: "acq_payment_invoicereg",
            },
            {
              value: "paymentregister",
              label: "Payment Register (A)",
              form: "acq_payment_paymentreg",
            },
            {
              value: "refundreport",
              label: "Refund Report (A)",
              form: "acq_payment_refundreport",
            },
          ],
        },
      ],
    },
  ],
  catalogue: [
    {
      value: "cataloguing",
      label: "Cataloguing",
      items: [
        {
          value: "inprocess",
          label: "Title(s) In-Process",
          form: "cat_cataloguing_titleinprocess",
          panel: "inprocess",
        },
        { value: "book", label: "Book", panel: "book" },
        { value: "theses", label: "Theses", panel: "theses" },
        {
          value: "dataop",
          label: "Data Operation",
          form: "cat_cataloguing_dataopeation",
          panel: "dataop",
        },
      ],
    },
    {
      value: "importexport",
      label: "Import/Export",
      items: [
        {
          value: "import",
          label: "Import MARC to SOUL",
          form: "cat_impexp_importfrommarc",
          panel: "import",
        },
        {
          value: "export",
          label: "Export to MARC",
          form: "cat_impexp_exportfrommarc",
          panel: "export",
        },
        {
          value: "ccf",
          label: "CCF To MARC",
          form: "cat_impexp_ccftomarc",
          panel: "ccf",
        },
        {
          value: "marcxml",
          label: "MARCXML to SOUL",
          form: "cat_impexp_imfrommarcxml2soul",
          panel: "marcxml",
        },
        {
          value: "addacc",
          label: "Add Acc No to Imported Data",
          form: "cat_impexp_addacc2imp",
          panel: "addacc",
        },
      ],
    },
    {
      value: "userservices",
      label: "User Services",
      items: [
        {
          value: "cas",
          label: "Current Awareness",
          form: "cat_userservices_cas",
          panel: "cas",
        },
        {
          value: "bibservice",
          label: "Bibliographic Service",
          form: "cat_userservices_biblioserv",
          panel: "bibservice",
        },
      ],
    },
    {
      value: "reports",
      label: "Reports",
      items: [
        {
          value: "basic",
          label: "Basic",
          form: "cat_reports_basic",
          panel: "basic",
        },
        {
          value: "advance",
          label: "Advance",
          form: "cat_reports_advance",
          panel: "advance",
        },
        {
          value: "spine",
          label: "Spine Label",
          form: "cat_reports_spinelabel",
          panel: "spine",
        },
        {
          value: "bookcard",
          label: "Book Card",
          form: "cat_reports_bookcard",
          panel: "bookcard",
        },
        {
          value: "catcard",
          label: "Catalogue Card",
          form: "cat_reports_cataloguecard",
          panel: "catcard",
        },
        {
          value: "register",
          label: "Accession Register",
          form: "cat_rpt_accregister",
          panel: "register",
        },
      ],
    },
  ],
  circulation: [
    {
      value: "transactions",
      label: "Transaction",
      items: [
        {
          value: "menu",
          label: "Transaction Menu",
          form: "cir_trans_transactionmenu",
          panel: "menu",
        },
        {
          value: "groups",
          label: "Circulation Group",
          form: "cir_trans_groupcirculation",
          panel: "groups",
        },
        {
          value: "title",
          label: "Search By Title",
          form: "cir_trans_searchbytitle",
          panel: "title",
        },
        {
          value: "memberlogin",
          label: "Member Login",
          form: "cir_trans_memberlogin",
          panel: "memberlogin",
        },
        {
          value: "bookbank",
          label: "Book-bank Issue",
          form: "cir_trans_bookbankissue",
          panel: "bookbank",
        },
        {
          value: "transfer",
          label: "Book Transfer",
          form: "cir_trans_booktransfer",
          panel: "transfer",
        },
        {
          value: "stock",
          label: "Stock Verification",
          form: "cir_trans_stockverification",
          panel: "stock",
        },
        {
          value: "overdue",
          label: "Overdue Charges",
          form: "cir_trans_overduecharges",
          panel: "overdue",
        },
        {
          value: "reminder",
          label: "Reminder",
          form: "cir_trans_remainder",
          panel: "reminder",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "issuehistory",
              label: "Issue History",
              form: "cir_trans_report_issuehistory",
            },
            {
              value: "overduelist",
              label: "Overdue Item List",
              form: "cir_trans_report_overdueitmlist",
            },
            {
              value: "finepayer",
              label: "Fine Register",
              form: "cir_trans_report_finepayer",
            },
            {
              value: "memlogrpt",
              label: "Member Log Report",
              form: "cir_trans_report_memlogrpt",
            },
            {
              value: "stokveri",
              label: "Stock Verification",
              form: "cir_trans_report_stokveri",
            },
          ],
        },
      ],
    },
    {
      value: "membership",
      label: "Membership",
      items: [
        {
          value: "new",
          label: "New Member",
          form: "cir_memship_newmem",
          panel: "new",
        },
        {
          value: "copy",
          label: "Copy Member",
          form: "cir_memship_copymember",
          panel: "copy",
        },
        {
          value: "search",
          label: "Search Member",
          form: "cir_memship_searchmember",
          panel: "search",
        },
        {
          value: "deleteall",
          label: "Delete Member(s)",
          form: "cir_memship_memberlisting",
          panel: "deleteall",
        },
        {
          value: "renew",
          label: "Renew Member(s)",
          form: "cir_memship_memberlisting",
          panel: "renewsingle",
        },
        {
          value: "renewmember",
          label: "Renewal",
          form: "cir_memship_renewmem",
          panel: "renew",
        },
        {
          value: "delete",
          label: "Delete Member",
          form: "cir_memship_deletemember",
          panel: "delete",
        },
        {
          value: "delgroup",
          label: "Delete Group",
          form: "cir_memship_report",
          panel: "delgroup",
        },
        {
          value: "rengroup",
          label: "Renew Group",
          form: "cir_memship_report",
          panel: "rengroup",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "memlisting",
              label: "Member Listing",
              form: "cir_memship_report_memlisting",
            },
            {
              value: "memshipcard",
              label: "Membership Card",
              form: "cir_memship_report_memshipcard",
            },
            {
              value: "nodue",
              label: "No Due Certificate",
              form: "cir_memship_report_nodue",
            },
            {
              value: "membarcdlisting",
              label: "Member Barcode Listing",
              form: "cir_memship_report_membarcdlisting",
            },
          ],
        },
      ],
    },
    {
      value: "maintenance",
      label: "Maintenance",
      items: [
        {
          value: "binding",
          label: "Binding",
          form: "cir_maintenance_binding",
          panel: "binding",
        },
        {
          value: "damage",
          label: "Damaged",
          form: "cir_maintenance_damaged",
          panel: "damage",
        },
        {
          value: "lost",
          label: "Lost",
          form: "cir_maintenance_lost",
          panel: "lost",
        },
        {
          value: "missing",
          label: "Missing",
          form: "cir_maintenance_missing",
          panel: "missing",
        },
        {
          value: "withdrawn",
          label: "Withdraw",
          form: "cir_maintenance_withdrawal",
          panel: "withdrawn",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "maintanc",
              label: "Maintenance Report",
              form: "cir_maintanance_report_maintanc",
            },
            {
              value: "locaton",
              label: "Location Report",
              form: "cir_maintanance_report_locaton",
            },
          ],
        },
      ],
    },
    {
      value: "ill",
      label: "Inter Library Loan (ILL)",
      items: [
        {
          value: "borrow",
          label: "ILL-Borrowing Book",
          form: "cir_ill_illreq",
          panel: "borrow",
        },
        {
          value: "lend",
          label: "ILL-Lending Book",
          form: "cir_ill_booklending",
          panel: "lend",
        },
      ],
    },
  ],
  serials: [
    {
      value: "titles",
      label: "Titles",
      items: [
        {
          value: "marc",
          label: "MARC21 Entry/Edit (S)",
          form: "sercon_titles_titleholding",
          panel: "marc",
        },
        {
          value: "entry",
          label: "Title Entry (S)",
          form: "sercon_titles_titleentry",
          panel: "entry",
        },
        {
          value: "update",
          label: "Title Update (S)",
          form: "sercon_titles_titleupdate",
          panel: "update",
        },
        {
          value: "article",
          label: "Article Indexing (S)",
          form: "sercon_titles_articleindexing",
          panel: "article",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "titlereport",
              label: "Title Report (S)",
              form: "sercon_titles_titlereport",
            },
            {
              value: "titleholding",
              label: "Title Holding Report (S)",
              form: "sercon_titles_titleholdingreport",
            },
          ],
        },
      ],
    },
    {
      value: "suggestions",
      label: "Suggestions",
      items: [
        {
          value: "new",
          label: "New Request (S)",
          form: "sercon_sugg_newrequest",
          panel: "new",
        },
        {
          value: "update",
          label: "Update Request (S)",
          form: "sercon_sugg_updatedrequest",
          panel: "update",
        },
        {
          value: "approval",
          label: "Approval Process (S)",
          form: "sercon_sugg_approvalprocess",
          panel: "approval",
        },
        {
          value: "select",
          label: "Select for Approval (S)",
          form: "sercon_sugg_selectforapproval",
          panel: "select",
        },
        {
          value: "rejected",
          label: "Approve Rejected (S)",
          form: "sercon_sugg_reapprovalrejected",
          panel: "rejected",
        },
        {
          value: "merge",
          label: "Merge into Data (S)",
          form: "sercon_sugg_mergeintodata",
          panel: "merge",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "requestreport",
              label: "Request Report (S)",
              form: "sercon_sugg_requestreport",
            },
          ],
        },
      ],
    },
    {
      value: "subscription",
      label: "Subscription",
      items: [
        {
          value: "order",
          label: "Order Process (S)",
          form: "sercon_suscrip_orderprocess",
          panel: "order",
        },
        {
          value: "cancel",
          label: "Order Cancellation (S)",
          form: "sercon_suscrip_ordercancellation",
          panel: "cancel",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "orderreport",
              label: "Order Report (S)",
              form: "sercon_suscrip_orderreport",
            },
            {
              value: "purchasereport",
              label: "Purchase Report (S)",
              form: "sercon_suscrip_purchaseorder",
            },
          ],
        },
      ],
    },
    {
      value: "checkin",
      label: "Check-In",
      items: [
        {
          value: "detail",
          label: "Check In Detail (S)",
          form: "sercon_checkin_checkindetails",
          panel: "detail",
        },
        {
          value: "schedule",
          label: "Schedule Generation (S)",
          form: "sercon_checkin_schedulegeneration",
          panel: "schedule",
        },
        {
          value: "nonreceipt",
          label: "Non Receipt Process (S)",
          form: "sercon_checkin_nonreceivedprocess",
          panel: "nonreceipt",
        },
        {
          value: "removereceived",
          label: "Remove Received (S)",
          form: "sercon_checkin_removereceived",
          panel: "removereceived",
        },
        {
          value: "reminder",
          label: "Reminder Letter (S)",
          form: "sercon_checkin_reminderletter",
          panel: "reminder",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "checkinreport",
              label: "Check In Report (S)",
              form: "sercon_checkin_checkinreport",
            },
          ],
        },
      ],
    },
    {
      value: "combinding",
      label: "Commercial Binding",
      items: [
        {
          value: "order",
          label: "Order Process (SC)",
          form: "sercon_binding_orderprocess",
          panel: "order",
        },
        {
          value: "receiving",
          label: "Receiving (SC)",
          form: "sercon_binding_receivingaccessioning",
          panel: "receiving",
        },
        {
          value: "prepare",
          label: "Preparation of Sets (SC)",
          form: "sercon_binding_preparationofsets",
          panel: "prepare",
        },
        {
          value: "invoice",
          label: "Invoice Process (SC)",
          form: "sercon_binding_invoiceprocess",
          panel: "invoice",
        },
        {
          value: "payment",
          label: "Payment (SC)",
          form: "sercon_binding_payment",
          panel: "payment",
        },
        {
          value: "reminder",
          label: "Reminder To Binder (SC)",
          form: "sercon_binding_remindertobinder",
          panel: "reminder",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "bindingreport",
              label: "Binding Report (SC)",
              form: "sercon_binding_bindingreport",
            },
            {
              value: "boundlabel",
              label: "Bound Volume Label (SC)",
              form: "sercon_binding_boundvolumelab",
            },
            {
              value: "purchasebinding",
              label: "Binding Purchase Order (SC)",
              form: "sercon_binding_orderbinding",
            },
          ],
        },
      ],
    },
    {
      value: "inhousebinding",
      label: "In-House Binding",
      items: [
        {
          value: "prepare",
          label: "Preparation of Sets (SI)",
          form: "sercon_inhousebinding_preparationofsets",
          panel: "prepare",
        },
        {
          value: "receiving",
          label: "Receiving (SI)",
          form: "sercon_inhousebinding_receiving",
          panel: "receiving",
        },
      ],
    },
    {
      value: "payment",
      label: "Payment",
      items: [
        {
          value: "invoice",
          label: "Invoice Process (S)",
          form: "sercon_payment_invoiceprocess",
          panel: "invoice",
        },
        {
          value: "pay",
          label: "Payment Process (S)",
          form: "sercon_payment_paymentprocess",
          panel: "pay",
        },
        {
          value: "forward",
          label: "Forwarding to Account (S)",
          form: "sercon_payment_forwardingtoaccount",
          panel: "forward",
        },
        {
          value: "forwardvendor",
          label: "Forwarding to Vendor (S)",
          form: "sercon_payment_forwardingtovendor",
          panel: "forwardvendor",
        },
        {
          value: "refund",
          label: "Refund Process (S)",
          form: "sercon_payment_refundprocess",
          panel: "refund",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "invoicereport",
              label: "Invoice Report (S)",
              form: "sercon_payment_invoicereport",
            },
            {
              value: "paymentreport",
              label: "Payment Report (S)",
              form: "sercon_payment_paymentreport",
            },
            {
              value: "refundreport",
              label: "Refund Report (S)",
              form: "sercon_payment_refundreport",
            },
          ],
        },
      ],
    },
  ],
  administration: [
    {
      value: "user",
      label: "User Settings",
      items: [
        {
          value: "user",
          label: "Create User",
          form: "adm_us_user",
          panel: "user",
        },
        {
          value: "group",
          label: "Create Group",
          form: "adm_us_group",
          panel: "group",
        },
        {
          value: "password",
          label: "Change Password",
          form: "adm_us_password",
          panel: "password",
        },
        {
          value: "opac",
          label: "OPAC - Configuration",
          form: "adm_sys_opacconfig",
          panel: "opac",
        },
        {
          value: "update",
          label: "Check for Updates",
          form: null,
          panel: "update",
        },
      ],
    },
    {
      value: "system",
      label: "System Settings",
      items: [
        {
          value: "milibrary",
          label: "Library Information",
          form: "adm_sys_libinfo",
          panel: "milibrary",
        },
        {
          value: "theme",
          label: "Theme Configuration",
          form: "adm_sys_themeconfig",
          panel: "theme",
        },
        {
          value: "collections",
          label: "Collection Type",
          form: "adm_ss_collectiontype",
          panel: "collections",
        },
        {
          value: "label",
          label: "Label Setting",
          form: "adm_ss_lablesettings",
          panel: "label",
        },
        {
          value: "letterlayout",
          label: "Letter Layout",
          form: "adm_ss_letterlayout",
          panel: "letterlayout",
        },
        {
          value: "letternumber",
          label: "Letter Number Setting",
          form: "adm_ss_letternumber",
          panel: "letternumber",
        },
        {
          value: "email",
          label: "Email & SMS Settings",
          form: "adm_ss_email",
          panel: "email",
        },
        {
          value: "image",
          label: "Image Upload",
          form: "adm_ss_imagemodification",
          panel: "image",
        },
        {
          value: "createindex",
          label: "Generate Index",
          form: null,
          panel: "createindex",
        },
        {
          value: "databasebackup",
          label: "Database Backup",
          form: "adm_ss_databackup",
          panel: "databasebackup",
        },
      ],
    },
    {
      value: "acquisition",
      label: "Acquisition Master",
      items: [
        {
          value: "vendors",
          label: "Vendor Management (AM)",
          form: "adm_am_vendormanagement",
          panel: "vendors",
        },
        {
          value: "vendorreport",
          label: "Vendor Report (AM)",
          form: "adm_am_vendorrpt",
          panel: "vendorreport",
        },
      ],
    },
    {
      value: "catalogue",
      label: "Catalogue Master",
      items: [
        {
          value: "leader",
          label: "Leader",
          form: "adm_cm_leader",
          panel: "leader",
        },
        {
          value: "fixedfield",
          label: "Fixed Field",
          form: "adm_cm_fixedfield",
          panel: "fixedfield",
        },
        {
          value: "classifications",
          label: "Classification Scheme",
          form: "adm_cm_classificationscheme",
          panel: "classifications",
        },
        {
          value: "dataentry",
          label: "Data Entry Template",
          form: "adm_cm_dataentrytemp",
          panel: "dataentry",
        },
        {
          value: "reporttemplate",
          label: "Report Template",
          form: "adm_cm_reporttemp",
          panel: "reporttemplate",
        },
        {
          value: "deletebib",
          label: "Delete Bibliography",
          form: "adm_cm_deletebibliography",
          panel: "deletebib",
        },
        {
          value: "globalsearch",
          label: "Global Search & Replace",
          form: "adm_cm_globalsearchandreplace",
          panel: "globalsearch",
        },
      ],
    },
    {
      value: "circulation",
      label: "Circulation Master",
      items: [
        {
          value: "calendar",
          label: "Calendar",
          form: "adm_circumas_calender",
          panel: "calendar",
        },
        {
          value: "categories",
          label: "Category",
          form: "adm_circumas_catagory",
          panel: "categories",
        },
        {
          value: "membertypes",
          label: "Member Type",
          form: "adm_circumas_membertype",
          panel: "membertypes",
        },
        {
          value: "card",
          label: "Customize Member Card",
          form: "adm_circumas_customisemembercard",
          panel: "card",
        },
        {
          value: "importmembers",
          label: "Import Members",
          form: "adm_circumas_importmembers",
          panel: "importmembers",
        },
        {
          value: "resettransactions",
          label: "Reset Item",
          form: "adm_circumas_resetitems",
          panel: "resettransactions",
        },
        {
          value: "resetmember",
          label: "Reset Member",
          form: "adm_circumas_resettransaction",
          panel: "resetmember",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "categorylisting",
              label: "Category Listing",
              form: "adm_circumas_ctgrylist",
            },
            {
              value: "institutelist",
              label: "Institute List",
              form: "adm_circumas_instlist",
            },
          ],
        },
      ],
    },
    {
      value: "serials",
      label: "Serials Master",
      items: [
        {
          value: "frequencies",
          label: "Frequency Master",
          form: "adm_sm_frequency",
          panel: "frequencies",
        },
        {
          value: "deliverymodes",
          label: "Delivery Mode",
          form: "adm_sm_deliverymode",
          panel: "deliverymodes",
        },
        {
          value: "editions",
          label: "Edition Master",
          form: "adm_sm_edition",
          panel: "editions",
        },
        {
          value: "bindingtype",
          label: "Binding Type",
          form: "adm_sm_bindingtype",
          panel: "bindingtype",
        },
        {
          value: "serialvendors",
          label: "Vendor Management (SM)",
          form: "adm_sm_vendor",
          panel: "serialvendors",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "deliveryreport",
              label: "Delivery Report",
              form: "sercon_payment_paymentreport",
            },
            {
              value: "frequencyreport",
              label: "Frequency Report",
              form: "adm_sm_freqncyrpt",
            },
            {
              value: "vendorreport",
              label: "Vendor Report (SM)",
              form: "adm_sm_vendorrpt",
            },
          ],
        },
      ],
    },
    {
      value: "general",
      label: "General Master",
      items: [
        {
          value: "institute",
          label: "Institute Details",
          form: "adm_gm_institutedetail",
          panel: "institute",
        },
        {
          value: "currencies",
          label: "Currency",
          form: "adm_gm_currency",
          panel: "currencies",
        },
        {
          value: "countries",
          label: "Country",
          form: "adm_gm_country",
          panel: "countries",
        },
        {
          value: "languages",
          label: "Language",
          form: "adm_gm_language",
          panel: "languages",
        },
        {
          value: "materials",
          label: "Physical Media",
          form: "adm_gm_physicalmedia",
          panel: "materials",
        },
        {
          value: "subjects",
          label: "Subject",
          form: "adm_gm_subject",
          panel: "subjects",
        },
        {
          value: "budgets",
          label: "Budget Management",
          form: "adm_gm_budget",
          panel: "budgets",
        },
        {
          value: "budgetprocess",
          label: "Budget Process",
          form: "adm_gm_budget",
          panel: "budgetprocess",
        },
        {
          value: "budgettransfers",
          label: "Budget Transfer",
          form: "adm_gm_budgettransfer",
          panel: "budgettransfers",
        },
        {
          value: "ill",
          label: "Inter Library Loan Membership",
          form: "adm_gm_newlibrary",
          panel: "ill",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            {
              value: "budgettransfer",
              label: "Budget Transfer Report",
              form: "adm_gm_budgettransrpt",
            },
            {
              value: "budgetreport",
              label: "Budget Report",
              form: "adm_gm_budgetrpt",
            },
            {
              value: "currencyreport",
              label: "Currency Report",
              form: "adm_gm_currencyrpt",
            },
            {
              value: "institutereport",
              label: "Institute Report",
              form: "adm_gm_instrpt",
            },
          ],
        },
      ],
    },
  ],
  opac: [
    {
      value: "search",
      label: "OPAC",
      items: [
        {
          value: "simple",
          label: "Simple Search",
          form: "opac_simplesearch",
          panel: "simple",
        },
        {
          value: "boolean",
          label: "Boolean Search",
          form: "opac_booleansearch",
          panel: "boolean",
        },
        {
          value: "advanced",
          label: "Advanced Boolean Search",
          form: "opac_advbooleansearch",
          panel: "advanced",
        },
        {
          value: "member",
          label: "Member OPAC",
          form: "opac_memberopac",
          panel: "member",
        },
        {
          value: "reports",
          label: "Reports",
          reports: [
            { value: "basic", label: "Basic Report", form: "opac_rpt" },
            { value: "full", label: "Full Report", form: "opac_rpt" },
            { value: "marc", label: "MARC Report", form: "opac_rpt" },
          ],
        },
      ],
    },
  ],
};

export function moduleSections(module) {
  return (SOUL_MENU[module] || []).map(({ value, label }) => ({
    value,
    label,
  }));
}

export function sectionItems(module, section) {
  const found = (SOUL_MENU[module] || []).find(
    (item) => item.value === section,
  );

  return found?.items || [];
}

export function findItem(module, section, value) {
  return (
    sectionItems(module, section).find((item) => item.value === value) || null
  );
}

export function soulPath(module, section, item, report) {
  const moduleTitle = (SOUL_MENU[module] || []).find(
    (entry) => entry.value === section,
  )?.label;
  const parts = [
    module === "administration"
      ? "Administration"
      : module === "catalogue"
        ? "Catalogue"
        : module === "serials"
          ? "Serials Control"
          : module === "acquisition"
            ? "Acquisition"
            : module === "circulation"
              ? "Circulation"
              : "OPAC",
    moduleTitle,
    item?.label,
    report?.label,
  ];

  return parts.filter(Boolean).join(" -> ");
}
