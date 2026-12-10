use std::collections::HashSet;

use axum::extract::{Path, Query, State};
use axum::routing::{delete, get, post, put};
use axum::{Json, Router};
use base64::Engine;
use chrono::Local;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::auth::{clear_user_cache, require_privilege, AuthUser};
use crate::crypto::{encrypt_password, hash_answer, password_matches, MAX_SECRET_LEN};
use crate::db::SqlParam;
use crate::error::{ApiError, ApiResult};
use crate::routes::common::{
    float_of, int_of, param_datetime, parse_date, placeholders, text_of, truthy,
};
use crate::AppState;

#[derive(Clone, Copy)]
struct FieldDef {
    name: &'static str,
    label: &'static str,
    kind: &'static str,
    required: bool,
}

struct MasterDef {
    name: &'static str,
    label: &'static str,
    table: &'static str,
    keys: &'static [&'static str],
    fields: &'static [FieldDef],
}

const fn def_field(
    name: &'static str,
    label: &'static str,
    kind: &'static str,
    required: bool,
) -> FieldDef {
    FieldDef {
        name,
        label,
        kind,
        required,
    }
}

const fn f(name: &'static str, label: &'static str) -> FieldDef {
    def_field(name, label, "text", false)
}

const fn fr(name: &'static str, label: &'static str) -> FieldDef {
    def_field(name, label, "text", true)
}

const fn ft(name: &'static str, label: &'static str, kind: &'static str) -> FieldDef {
    def_field(name, label, kind, false)
}

const fn ftr(name: &'static str, label: &'static str, kind: &'static str) -> FieldDef {
    def_field(name, label, kind, true)
}

const MASTER_DEFS: &[MasterDef] = &[
    MasterDef {
        name: "countries",
        label: "Countries",
        table: "CountryMaster",
        keys: &["Code"],
        fields: &[fr("Code", "Code"), fr("Country", "Country")],
    },
    MasterDef {
        name: "currencies",
        label: "Currency",
        table: "a_currency",
        keys: &["a_c_cd"],
        fields: &[
            fr("a_c_cd", "Currency Code"),
            fr("a_c_nm", "Currency Name"),
            ftr("a_c_rate", "Exchange Rate", "number"),
            f("a_c_country", "Country"),
            ft("a_c_dt", "Effective Date", "date"),
        ],
    },
    MasterDef {
        name: "languages",
        label: "Languages",
        table: "LanguageMaster",
        keys: &["Code"],
        fields: &[fr("Code", "Code"), fr("BibLanguage", "Language")],
    },
    MasterDef {
        name: "subjects",
        label: "Subjects",
        table: "bk_subject",
        keys: &["bk_subject"],
        fields: &[
            fr("bk_subject", "Subject"),
            fr("bk_classno", "Class Number"),
        ],
    },
    MasterDef {
        name: "materials",
        label: "Physical Media",
        table: "LibMaterials",
        keys: &["Code"],
        fields: &[fr("Code", "Code"), fr("Description", "Description")],
    },
    MasterDef {
        name: "classifications",
        label: "Classification Schemes",
        table: "ClassificationScheme",
        keys: &["ClsfnScheme"],
        fields: &[fr("ClsfnScheme", "Scheme Code")],
    },
    MasterDef {
        name: "frequencies",
        label: "Frequencies",
        table: "s_frequency",
        keys: &["s_f_cd"],
        fields: &[
            fr("s_f_cd", "Code"),
            fr("s_f_nm", "Frequency"),
            ft("s_f_dd", "Days", "number"),
            ft("s_f_mm", "Months", "number"),
            ft("s_f_yy", "Years", "number"),
            ft("s_f_iss", "Issues / Year", "number"),
            ft("s_f_dmy", "Day/Month/Year", "flag"),
        ],
    },
    MasterDef {
        name: "deliverymodes",
        label: "Delivery Modes",
        table: "s_mode",
        keys: &["s_mode_cd"],
        fields: &[
            fr("s_mode_cd", "Code"),
            fr("s_mode_desc", "Delivery Mode"),
        ],
    },
    MasterDef {
        name: "editions",
        label: "Editions",
        table: "s_edition",
        keys: &["s_ed_type"],
        fields: &[
            fr("s_ed_type", "Edition Code"),
            fr("s_ed_name", "Edition Name"),
        ],
    },
    MasterDef {
        name: "membertypes",
        label: "Member Types",
        table: "m_type",
        keys: &["MemberType"],
        fields: &[
            fr("MemberType", "Member Type"),
            ftr("MaximumMoney", "Maximum Fine", "number"),
            ftr("MaximumBooks", "Maximum Books", "number"),
            ftr("EndDate", "End Date", "date"),
        ],
    },
    MasterDef {
        name: "weekoff",
        label: "Weekly Calendar",
        table: "m_weekoffDay",
        keys: &["WeekOffDay"],
        fields: &[fr("WeekOffDay", "Week Off Day")],
    },
    MasterDef {
        name: "serialvendors",
        label: "Serial Vendors",
        table: "s_supplier",
        keys: &["a_s_cd"],
        fields: &[
            fr("a_s_cd", "Vendor Code"),
            fr("a_s_nm", "Vendor Name"),
            ft("a_s_type", "Vendor Type", "flag"),
        ],
    },
    MasterDef {
        name: "vendors",
        label: "Vendors",
        table: "a_supplier_detail",
        keys: &["a_s_cd"],
        fields: &[
            fr("a_s_cd", "Vendor Code"),
            fr("a_s_name", "Vendor Name"),
            f("a_s_status", "Status"),
            f("a_s_add1", "Address Line 1"),
            f("a_s_add2", "Address Line 2"),
            f("a_s_city", "City"),
            f("a_s_country", "Country"),
            f("a_s_pin", "PIN"),
            f("a_s_cont_per", "Contact Person"),
            f("a_s_email", "Email"),
            f("a_s_phone", "Phone"),
            f("a_s_fax", "Fax"),
            ft("a_s_remark", "Remarks", "textarea"),
        ],
    },
    MasterDef {
        name: "emailtemplates",
        label: "Email Templates",
        table: "Email_Master",
        keys: &["EID"],
        fields: &[
            ftr("EID", "Template ID", "int"),
            fr("Status", "Status"),
            ftr("Message", "Message", "textarea"),
            ft("Isemailenable", "Email Enabled", "flag"),
        ],
    },
    MasterDef {
        name: "letterformats",
        label: "Letter Formats",
        table: "letter_formats",
        keys: &["letter_name"],
        fields: &[
            fr("letter_name", "Letter Name"),
            f("letter_fullname", "Description"),
            f("subject", "Subject"),
            ft("letter_format", "Letter Format", "textarea"),
        ],
    },
    MasterDef {
        name: "budgets",
        label: "Budget Heads",
        table: "a_budget",
        keys: &["a_b_budget_code"],
        fields: &[
            ftr("a_b_budget_code", "Budget Code", "int"),
            ftr("a_group_id", "Group ID", "number"),
            fr("a_b_year1", "From Year"),
            fr("a_b_year2", "To Year"),
            fr("budget_head", "Budget Head"),
            ft("a_b_op_bal", "Opening Balance", "number"),
            ft("a_b_amt", "Allocated Amount", "number"),
            ft("a_b_poraised_amt", "Raised Amount", "number"),
            ft("a_b_exp_amt", "Expenditure", "number"),
            ft("a_b_effective_date", "Effective Date", "date"),
            ft("a_b_remarks", "Remarks", "textarea"),
        ],
    },
    MasterDef {
        name: "budgettransfers",
        label: "Budget Transfers",
        table: "a_budget_transaction",
        keys: &["a_b_transid"],
        fields: &[
            fr("a_b_transid", "Transfer ID"),
            ft("a_b_sourcecode", "Source Budget Code", "number"),
            ft("a_b_destcode", "Destination Budget Code", "number"),
            f("a_b_fyear1", "Financial Year From"),
            f("a_b_fyear2", "Financial Year To"),
            f("a_b_fyear3", "Budget Year From"),
            f("a_b_fyear4", "Budget Year To"),
            ft("a_b_transamt", "Transfer Amount", "number"),
            ft("a_b_transdate", "Transfer Date", "date"),
            ft("a_b_remarks", "Remarks", "textarea"),
        ],
    },
    MasterDef {
        name: "leader",
        label: "Leader and Fixed Fields",
        table: "Last_LeaderFixedField",
        keys: &["Leader"],
        fields: &[
            fr("Leader", "Leader"),
            f("BibliFixedField", "Bibliographic Fixed Field"),
            f("AuthorityFixedField", "Authority Fixed Field"),
        ],
    },
    MasterDef {
        name: "dataentrytemplates",
        label: "Data Entry Templates",
        table: "BibliTemplateMain",
        keys: &["TemplateID"],
        fields: &[
            fr("TemplateID", "Template ID"),
            fr("TemplateName", "Template Name"),
            f("IsDefault", "Default"),
            ft("Remark", "Remark", "textarea"),
        ],
    },
    MasterDef {
        name: "reporttemplates",
        label: "Report Templates",
        table: "ReportTemplateMain",
        keys: &["TempID"],
        fields: &[
            ftr("TempID", "Template ID", "int"),
            fr("ReportTempName", "Template Name"),
            f("IsDefault", "Default"),
            f("Height", "Height"),
            f("Width", "Width"),
            ft("Remark", "Remark", "textarea"),
        ],
    },
    MasterDef {
        name: "cardtemplates",
        label: "Membership Card Templates",
        table: "MemCardTemplateMain",
        keys: &["mTempID"],
        fields: &[
            ftr("mTempID", "Template ID", "int"),
            fr("mTempName", "Template Name"),
            f("mIsDefault", "Default"),
            f("mHeight", "Height"),
            f("mWidth", "Width"),
            ft("mInstruction", "Instruction", "textarea"),
            ft("mRemark", "Remark", "textarea"),
        ],
    },
    MasterDef {
        name: "categories",
        label: "Member Categories",
        table: "m_ctgry",
        keys: &["ctgry_cd"],
        fields: &[
            fr("ctgry_cd", "Category Code"),
            fr("ctgry_desc", "Category"),
            ftr("ctgry_duration", "Loan Duration (Days)", "int"),
            ftr("ctgry_charges", "Charges", "number"),
            ftr("max_due", "Maximum Due", "number"),
            ft("ctgry_deposit", "Deposit", "number"),
            ft("ctgry_end_dt", "End Date", "date"),
            ft("max_BookAllow", "Maximum Books", "int"),
        ],
    },
    MasterDef {
        name: "collections",
        label: "Collection Types",
        table: "accession_ctype",
        keys: &["cid"],
        fields: &[
            fr("cid", "Collection ID"),
            fr("collection_type", "Collection Type"),
            fr("prefix", "Accession Prefix"),
            f("lastaccno", "Last Accession Number"),
            ft("totallength", "Accession Length", "number"),
        ],
    },
];

const RESET_STATUSES: &str = "'IS','IR','ON','OP','GR','IL'";

const ADMIN_POLICY: crate::auth::PrivilegePolicy = crate::auth::PrivilegePolicy {
    read_ranges: &[(900, 999)],
    read_codes: &[],
    write_ranges: &[(900, 999)],
    write_codes: &[],
};

pub fn router(state: AppState) -> Router<AppState> {
    Router::new()
        .route("/api/admin/users", get(users).post(save_user))
        .route("/api/admin/users/{user_id}", get(user_detail).delete(delete_user))
        .route("/api/admin/groups", get(groups).post(save_group))
        .route("/api/admin/groups/{group_id}", delete(delete_group))
        .route("/api/admin/privileges", get(privileges))
        .route("/api/admin/library", get(library).put(save_library))
        .route("/api/admin/theme", get(theme).put(save_theme))
        .route("/api/admin/masters", get(master_definitions))
        .route("/api/admin/masters/{name}", get(master_rows).post(master_create))
        .route(
            "/api/admin/masters/{name}/{key}",
            put(master_update).delete(master_delete),
        )
        .route("/api/admin/settings/labels", get(label_settings))
        .route(
            "/api/admin/settings/letter-numbers",
            get(letter_number_settings),
        )
        .route(
            "/api/admin/settings/binding-types",
            get(binding_type_settings),
        )
        .route("/api/admin/settings/backup-info", get(backup_info))
        .route("/api/admin/settings/index-info", get(index_info))
        .route("/api/admin/images", get(images).post(upload_image))
        .route("/api/admin/images/{image_id}", delete(delete_image))
        .route("/api/admin/reset/summary", get(reset_summary))
        .route("/api/admin/reset/all", post(reset_all))
        .route(
            "/api/admin/reset/member/{code}",
            get(member_reset_preview).post(member_reset),
        )
        .route_layer(axum::middleware::from_fn_with_state(
            (state, ADMIN_POLICY),
            crate::auth::enforce_policy,
        ))
}

fn param_of(value: &Value) -> SqlParam {
    match value {
        Value::Null => SqlParam::Null,
        Value::Bool(value) => SqlParam::Bool(*value),
        Value::Number(number) => {
            if let Some(int) = number.as_i64() {
                SqlParam::Int(int)
            } else {
                SqlParam::Float(number.as_f64().unwrap_or(0.0))
            }
        }
        Value::String(text) => SqlParam::Str(text.clone()),
        other => SqlParam::Str(text_of(other)),
    }
}

fn int_param(value: Option<i64>) -> SqlParam {
    match value {
        Some(value) => SqlParam::Int(value),
        None => SqlParam::Null,
    }
}

fn master_def(name: &str) -> ApiResult<&'static MasterDef> {
    MASTER_DEFS
        .iter()
        .find(|definition| definition.name == name)
        .ok_or_else(|| ApiError::not_found("Unknown master table."))
}

fn field_json(field: &FieldDef) -> Value {
    json!({
        "name": field.name,
        "label": field.label,
        "type": field.kind,
        "required": field.required,
    })
}

fn master_value(field: &FieldDef, value: &Value) -> SqlParam {
    let empty = value.is_null() || matches!(value, Value::String(text) if text.is_empty());
    if empty {
        return SqlParam::Null;
    }
    match field.kind {
        "int" => SqlParam::Int(match value {
            Value::String(text) => text
                .trim()
                .parse::<f64>()
                .map(|number| number as i64)
                .unwrap_or(0),
            other => float_of(other) as i64,
        }),
        "number" => SqlParam::Float(float_of(value)),
        "date" => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => SqlParam::Null,
        },
        _ => SqlParam::Str(text_of(value).trim().to_string()),
    }
}

fn is_missing(param: &SqlParam) -> bool {
    match param {
        SqlParam::Null => true,
        SqlParam::Str(text) => text.is_empty(),
        _ => false,
    }
}

fn value_of<'a>(values: &'a [(String, SqlParam)], column: &str) -> Option<&'a SqlParam> {
    values
        .iter()
        .find(|(name, _)| name == column)
        .map(|(_, value)| value)
}

fn error_text(error: &ApiError) -> String {
    match &error.detail {
        Value::String(text) => text.clone(),
        other => other.to_string(),
    }
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct UserBody {
    #[serde(rename = "userId")]
    user_id: Option<i64>,
    username: String,
    password: String,
    #[serde(rename = "groupId")]
    group_id: Option<i64>,
    #[serde(rename = "libId")]
    lib_id: String,
    question: String,
    answer: String,
    email: String,
    phone: String,
    mobile: String,
    address: String,
    city: String,
    pin: String,
    state: String,
    country: String,
    comment: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct GroupBody {
    #[serde(rename = "groupId")]
    group_id: Option<i64>,
    #[serde(rename = "groupName")]
    group_name: String,
    privileges: Vec<String>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct LibraryBody {
    #[serde(rename = "Lib_Nm")]
    lib_nm: String,
    #[serde(rename = "Uni_Nm")]
    uni_nm: String,
    #[serde(rename = "Librarian_nm")]
    librarian_nm: String,
    #[serde(rename = "Addr1")]
    addr1: String,
    #[serde(rename = "Addr2")]
    addr2: String,
    #[serde(rename = "City")]
    city: String,
    #[serde(rename = "PIN")]
    pin: String,
    #[serde(rename = "Phone")]
    phone: String,
    #[serde(rename = "fax")]
    fax: String,
    #[serde(rename = "email")]
    email: String,
    #[serde(rename = "LibraryID")]
    library_id: String,
    #[serde(rename = "Technical_Person_Name")]
    technical_person_name: String,
    #[serde(rename = "Technical_Person_Division")]
    technical_person_division: String,
    #[serde(rename = "Technical_Person_ContactNo")]
    technical_person_contact_no: String,
    #[serde(rename = "Technical_Person_Email")]
    technical_person_email: String,
    #[serde(rename = "Library_Person_Name")]
    library_person_name: String,
    #[serde(rename = "Library_Person_Division")]
    library_person_division: String,
    #[serde(rename = "Library_Person_ContactNo")]
    library_person_contact_no: String,
    #[serde(rename = "Library_Person_Email")]
    library_person_email: String,
}

async fn users(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let rows = state
        .db
        .query(
            "SELECT u.UserId, u.U_Name, u.GroupID, u.LibID, u.Email, u.Phone, u.Mobile, \
             u.City, u.Question, g.GroupName FROM UserDetail u \
             LEFT JOIN SGroup g ON g.GroupId = u.GroupID ORDER BY u.U_Name",
            &[],
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

async fn user_detail(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(user_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let row = state
        .db
        .query_one(
            "SELECT u.UserId, u.U_Name, u.GroupID, u.LibID, u.Email, u.Phone, \
             u.Mobile, u.Addr, u.City, u.Pin, u.State, u.Country, u.Comment, \
             u.Question, '' AS Answer, g.GroupName FROM UserDetail u \
             LEFT JOIN SGroup g ON g.GroupId = u.GroupID WHERE u.UserId = ?",
            &[SqlParam::Int(user_id)],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("User does not exist."))?;
    Ok(Json(row))
}

async fn save_user(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(body): Json<UserBody>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let username = body.username.trim().to_string();
    if username.is_empty() {
        return Err(ApiError::bad_request("Please enter user name."));
    }
    if body.password.trim().len() > MAX_SECRET_LEN {
        return Err(ApiError::bad_request("Password is too long (max 128 characters)."));
    }
    let mut conn = state.db.conn().await?;
    if let Some(group_id) = body.group_id {
        if group_id != 0 {
            if let Some(grp) = conn
                .query_one(
                    "SELECT TOP 1 PrivilegeList FROM SGroup WHERE GroupId = ?",
                    &[SqlParam::Int(group_id)],
                )
                .await?
            {
                let privs = text_of(grp.get("PrivilegeList").unwrap_or(&Value::Null));
                if privs.split(':').any(|p| p.trim() == "999") {
                    require_privilege(&user, "999")?;
                }
            }
        }
    }
    let user_id: Option<i64> = match body.user_id {
        Some(user_id) if user_id != 0 => {
            let existing = conn
                .query_one(
                    "SELECT TOP 1 * FROM UserDetail WHERE UserId = ?",
                    &[SqlParam::Int(user_id)],
                )
                .await?
                .ok_or_else(|| ApiError::not_found("User does not exist."))?;
            let existing_name = text_of(existing.get("U_Name").unwrap_or(&Value::Null));
            if existing_name.eq_ignore_ascii_case("superuser")
                || username.eq_ignore_ascii_case("superuser")
            {
                require_privilege(&user, "999")?;
            }
            let stored = text_of(existing.get("U_Pass").unwrap_or(&Value::Null));
            let mut password = param_of(existing.get("U_Pass").unwrap_or(&Value::Null));
            if !body.password.trim().is_empty() {
                if !password_matches(&stored, &body.password) {
                    password = SqlParam::Str(encrypt_password(&body.password));
                }
            }
            let answer_param = if body.answer.trim().is_empty() {
                param_of(existing.get("Answer").unwrap_or(&Value::Null))
            } else {
                SqlParam::Str(hash_answer(&body.answer))
            };
            conn.execute(
                "UPDATE UserDetail SET U_Name=?, U_Pass=?, GroupID=?, LibID=?, Question=?, \
                 Answer=?, Email=?, Phone=?, Mobile=?, Addr=?, City=?, Pin=?, State=?, \
                 Country=?, Comment=? WHERE UserId=?",
                &[
                    SqlParam::Str(username),
                    password,
                    int_param(body.group_id),
                    SqlParam::Str(body.lib_id),
                    SqlParam::Str(body.question),
                    answer_param,
                    SqlParam::Str(body.email),
                    SqlParam::Str(body.phone),
                    SqlParam::Str(body.mobile),
                    SqlParam::Str(body.address),
                    SqlParam::Str(body.city),
                    SqlParam::Str(body.pin),
                    SqlParam::Str(body.state),
                    SqlParam::Str(body.country),
                    SqlParam::Str(body.comment),
                    SqlParam::Int(user_id),
                ],
            )
            .await?;
            Some(user_id)
        }
        _ => {
            if body.password.trim().is_empty() {
                return Err(ApiError::bad_request(
                    "Please enter the password, blank password will not be accepted.",
                ));
            }
            let duplicate = conn
                .query_one(
                    "SELECT TOP 1 UserId FROM UserDetail WHERE U_Name = ?",
                    &[SqlParam::Str(username.clone())],
                )
                .await?;
            if duplicate.is_some() {
                return Err(ApiError::bad_request("User name already exists."));
            }
            let answer_hash = if body.answer.trim().is_empty() {
                String::new()
            } else {
                hash_answer(&body.answer)
            };
            conn.execute(
                "INSERT INTO UserDetail (U_Pass,U_Name,Addr,City,Pin,State,Country,Phone,\
                 Extention,Mobile,Email,Comment,Question,Answer,GroupID,LibID) \
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                &[
                    SqlParam::Str(encrypt_password(&body.password)),
                    SqlParam::Str(username.clone()),
                    SqlParam::Str(body.address),
                    SqlParam::Str(body.city),
                    SqlParam::Str(body.pin),
                    SqlParam::Str(body.state),
                    SqlParam::Str(body.country),
                    SqlParam::Str(body.phone),
                    SqlParam::Null,
                    SqlParam::Str(body.mobile),
                    SqlParam::Str(body.email),
                    SqlParam::Str(body.comment),
                    SqlParam::Str(body.question),
                    SqlParam::Str(answer_hash),
                    int_param(body.group_id),
                    SqlParam::Str(body.lib_id),
                ],
            )
            .await?;
            let row = conn
                .query_one(
                    "SELECT TOP 1 UserId FROM UserDetail WHERE U_Name = ? ORDER BY UserId DESC",
                    &[SqlParam::Str(username)],
                )
                .await?;
            row.as_ref()
                .map(|row| int_of(row.get("UserId").unwrap_or(&Value::Null)))
        }
    };
    conn.commit().await?;
    drop(conn);
    clear_user_cache(None);
    Ok(Json(json!({
        "ok": true,
        "message": "User saved successfully.",
        "userId": user_id,
    })))
}

async fn delete_user(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(user_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT TOP 1 * FROM UserDetail WHERE UserId = ?",
            &[SqlParam::Int(user_id)],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("User does not exist."))?;
    if text_of(row.get("U_Name").unwrap_or(&Value::Null)).to_lowercase() == "superuser" {
        return Err(ApiError::bad_request("SuperUser cannot be deleted."));
    }
    conn.execute(
        "DELETE FROM UserDetail WHERE UserId = ?",
        &[SqlParam::Int(user_id)],
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    clear_user_cache(None);
    Ok(Json(json!({
        "ok": true,
        "message": "User deleted successfully.",
    })))
}

async fn groups(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "901")?;
    let mut rows = state
        .db
        .query(
            "SELECT g.GroupId, g.GroupName, g.PrivilegeList, \
             (SELECT COUNT(*) FROM UserDetail u WHERE u.GroupID = g.GroupId) AS users \
             FROM SGroup g ORDER BY g.GroupId",
            &[],
        )
        .await?;
    for row in rows.iter_mut() {
        if let Some(object) = row.as_object_mut() {
            let list = object
                .get("PrivilegeList")
                .map(text_of)
                .unwrap_or_default();
            let privileges: Vec<Value> = list
                .split(':')
                .filter(|item| !item.is_empty())
                .map(|item| Value::String(item.to_string()))
                .collect();
            object.insert("Privileges".to_string(), Value::Array(privileges));
        }
    }
    Ok(Json(json!({ "items": rows })))
}

async fn save_group(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(body): Json<GroupBody>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "901")?;
    let name = body.group_name.trim().to_string();
    if name.is_empty() {
        return Err(ApiError::bad_request("Please enter group name."));
    }
    let mut seen: HashSet<String> = HashSet::new();
    let mut ordered: Vec<String> = Vec::new();
    for privilege in &body.privileges {
        if seen.insert(privilege.clone()) {
            ordered.push(privilege.clone());
        }
    }
    let privilege_list = format!("{}:", ordered.join(":"));
    let mut conn = state.db.conn().await?;
    let group_id: Option<i64> = match body.group_id {
        Some(group_id) if group_id != 0 => {
            conn.execute(
                "UPDATE SGroup SET GroupName = ?, PrivilegeList = ? WHERE GroupId = ?",
                &[
                    SqlParam::Str(name),
                    SqlParam::Str(privilege_list),
                    SqlParam::Int(group_id),
                ],
            )
            .await?;
            Some(group_id)
        }
        _ => {
            conn.execute(
                "INSERT INTO SGroup (GroupName, PrivilegeList) VALUES (?, ?)",
                &[SqlParam::Str(name), SqlParam::Str(privilege_list)],
            )
            .await?;
            let row = conn
                .query_one("SELECT MAX(GroupId) AS id FROM SGroup", &[])
                .await?;
            row.as_ref().and_then(|row| match row.get("id") {
                Some(Value::Null) | None => None,
                Some(value) => Some(int_of(value)),
            })
        }
    };
    conn.commit().await?;
    drop(conn);
    clear_user_cache(None);
    Ok(Json(json!({
        "ok": true,
        "message": "Group saved successfully.",
        "groupId": group_id,
    })))
}

async fn delete_group(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(group_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "901")?;
    let mut conn = state.db.conn().await?;
    let used = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) AS n FROM UserDetail WHERE GroupID = ?",
                &[SqlParam::Int(group_id)],
                json!(0),
            )
            .await?,
    );
    if used > 0 {
        return Err(ApiError::bad_request(
            "Group is assigned to users and cannot be deleted.",
        ));
    }
    conn.execute(
        "DELETE FROM SGroup WHERE GroupId = ?",
        &[SqlParam::Int(group_id)],
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    clear_user_cache(None);
    Ok(Json(json!({
        "ok": true,
        "message": "Group deleted successfully.",
    })))
}

async fn privileges(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let rows = state
        .db
        .query(
            "SELECT PrivilegeId, PrivilegeName FROM Privilege ORDER BY PrivilegeId",
            &[],
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

async fn library(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let row = state
        .db
        .query_one("SELECT TOP 1 * FROM m_libinfo", &[])
        .await?;
    Ok(Json(row.unwrap_or_else(|| json!({}))))
}

async fn save_library(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(body): Json<LibraryBody>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "999")?;
    state
        .db
        .execute(
            "UPDATE m_libinfo SET Lib_Nm=?, Uni_Nm=?, Librarian_nm=?, Addr1=?, Addr2=?, \
             City=?, PIN=?, Phone=?, fax=?, email=?, LibraryID=?, \
             Technical_Person_Name=?, Technical_Person_Division=?, \
             Technical_Person_ContactNo=?, Technical_Person_Email=?, \
             Library_Person_Name=?, Library_Person_Division=?, \
             Library_Person_ContactNo=?, Library_Person_Email=?",
            &[
                SqlParam::Str(body.lib_nm),
                SqlParam::Str(body.uni_nm),
                SqlParam::Str(body.librarian_nm),
                SqlParam::Str(body.addr1),
                SqlParam::Str(body.addr2),
                SqlParam::Str(body.city),
                SqlParam::Str(body.pin),
                SqlParam::Str(body.phone),
                SqlParam::Str(body.fax),
                SqlParam::Str(body.email),
                SqlParam::Str(body.library_id),
                SqlParam::Str(body.technical_person_name),
                SqlParam::Str(body.technical_person_division),
                SqlParam::Str(body.technical_person_contact_no),
                SqlParam::Str(body.technical_person_email),
                SqlParam::Str(body.library_person_name),
                SqlParam::Str(body.library_person_division),
                SqlParam::Str(body.library_person_contact_no),
                SqlParam::Str(body.library_person_email),
            ],
        )
        .await?;
    Ok(Json(json!({
        "ok": true,
        "message": "Library information saved successfully.",
    })))
}

async fn theme(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> ApiResult<Json<Value>> {
    let username = text_of(user.get("U_Name").unwrap_or(&Value::Null));
    let row = state
        .db
        .query_one(
            "SELECT TOP 1 Language, [Header], SubHeader, Theme FROM ThemeSettings \
             WHERE U_Name = ? ORDER BY U_Name",
            &[SqlParam::Str(username)],
        )
        .await?;
    Ok(Json(row.unwrap_or_else(|| {
        json!({ "Language": "English", "Theme": "deeppurple" })
    })))
}

async fn save_theme(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<Json<Value>> {
    let username = text_of(user.get("U_Name").unwrap_or(&Value::Null));
    let mut conn = state.db.conn().await?;
    let existing = conn
        .query_one(
            "SELECT TOP 1 * FROM ThemeSettings WHERE U_Name = ?",
            &[SqlParam::Str(username.clone())],
        )
        .await?;
    let language = body.get("Language").cloned().unwrap_or_else(|| json!("English"));
    let header = body.get("Header").cloned().unwrap_or(Value::Null);
    let sub_header = body.get("SubHeader").cloned().unwrap_or(Value::Null);
    let theme_value = body.get("Theme").cloned().unwrap_or_else(|| json!("deeppurple"));
    if existing.is_some() {
        conn.execute(
            "UPDATE ThemeSettings SET Language=?, [Header]=?, SubHeader=?, Theme=? WHERE U_Name=?",
            &[
                param_of(&language),
                param_of(&header),
                param_of(&sub_header),
                param_of(&theme_value),
                SqlParam::Str(username.clone()),
            ],
        )
        .await?;
    } else {
        conn.execute(
            "INSERT INTO ThemeSettings (Language, [Header], SubHeader, Theme, U_Name) \
             VALUES (?,?,?,?,?)",
            &[
                param_of(&language),
                param_of(&header),
                param_of(&sub_header),
                param_of(&theme_value),
                SqlParam::Str(username.clone()),
            ],
        )
        .await?;
    }
    conn.commit().await?;
    drop(conn);
    clear_user_cache(Some(&username));
    Ok(Json(json!({ "ok": true })))
}

async fn master_definitions(AuthUser(_user): AuthUser) -> ApiResult<Json<Value>> {
    let items: Vec<Value> = MASTER_DEFS
        .iter()
        .map(|definition| {
            json!({
                "name": definition.name,
                "label": definition.label,
                "keys": definition.keys,
                "fields": definition.fields.iter().map(field_json).collect::<Vec<_>>(),
            })
        })
        .collect();
    Ok(Json(json!({ "items": items })))
}

#[derive(Deserialize)]
struct MasterQuery {
    #[serde(default)]
    q: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn master_rows(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(name): Path<String>,
    Query(query): Query<MasterQuery>,
) -> ApiResult<Json<Value>> {
    let definition = master_def(&name)?;
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let select_list = definition
        .fields
        .iter()
        .map(|field| format!("[{}]", field.name))
        .collect::<Vec<_>>()
        .join(", ");
    let mut where_sql = String::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        let text_fields: Vec<&FieldDef> = definition
            .fields
            .iter()
            .filter(|field| matches!(field.kind, "text" | "flag" | "textarea"))
            .collect();
        if !text_fields.is_empty() {
            let conditions = text_fields
                .iter()
                .map(|field| format!("[{}] LIKE ?", field.name))
                .collect::<Vec<_>>()
                .join(" OR ");
            where_sql = format!(" WHERE {conditions}");
            for _ in 0..text_fields.len() {
                params.push(SqlParam::Str(like.clone()));
            }
        }
    }
    let order_field = definition.keys.first().copied().unwrap_or("Code");
    let table = definition.table;
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) FROM [{table}]{where_sql}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "SELECT {select_list} FROM [{table}]{where_sql} \
                 ORDER BY [{order_field}] OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn master_create(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(name): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let definition = master_def(&name)?;
    let mut values: Vec<(String, SqlParam)> = Vec::new();
    for field in definition.fields {
        if let Some(value) = payload.get(field.name) {
            values.push((field.name.to_string(), master_value(field, value)));
        }
    }
    for key in definition.keys {
        if value_of(&values, key).map(is_missing).unwrap_or(true) {
            return Err(ApiError::bad_request("Please fill all required fields."));
        }
    }
    for field in definition.fields {
        if field.required && value_of(&values, field.name).map(is_missing).unwrap_or(true) {
            return Err(ApiError::bad_request(format!(
                "Please enter {}.",
                field.label
            )));
        }
    }
    if name == "categories" {
        if value_of(&values, "last_operdt").is_none() {
            values.push((
                "last_operdt".to_string(),
                param_datetime(Local::now().naive_local()),
            ));
        }
        if value_of(&values, "user_cd").is_none() {
            let user_name = {
                let value = user.get("U_Name").unwrap_or(&Value::Null);
                if truthy(value) {
                    text_of(value)
                } else {
                    "SOUL".to_string()
                }
            };
            let truncated: String = user_name.chars().take(50).collect();
            values.push(("user_cd".to_string(), SqlParam::Str(truncated)));
        }
    }
    if name == "collections" && value_of(&values, "totallength").is_none() {
        values.push(("totallength".to_string(), SqlParam::Int(0)));
    }    let columns = values
        .iter()
        .map(|(column, _)| format!("[{column}]"))
        .collect::<Vec<_>>()
        .join(", ");
    let params: Vec<SqlParam> = values.into_iter().map(|(_, value)| value).collect();
    let mut conn = state.db.conn().await?;
    let result: ApiResult<()> = async {
        conn.execute(
            &format!(
                "INSERT INTO [{}] ({columns}) VALUES ({})",
                definition.table,
                placeholders(params.len())
            ),
            &params,
        )
        .await?;
        conn.commit().await?;
        Ok(())
    }
    .await;
    if let Err(error) = result {
        return Err(ApiError::bad_request(format!(
            "Unable to save the record: {}",
            error_text(&error)
        )));
    }
    Ok(Json(json!({
        "message": format!("{} record created.", definition.label),
    })))
}

async fn master_update(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path((name, key)): Path<(String, String)>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let definition = master_def(&name)?;
    let key_values: Vec<&str> = key.split('~').collect();
    if key_values.len() != definition.keys.len() {
        return Err(ApiError::bad_request("Invalid master record key."));
    }
    let mut assignments: Vec<String> = Vec::new();
    let mut params: Vec<SqlParam> = Vec::new();
    if let Some(object) = payload.as_object() {
        for (column, value) in object {
            let Some(field) = definition
                .fields
                .iter()
                .find(|field| field.name == column.as_str())
            else {
                continue;
            };
            if definition.keys.contains(&column.as_str()) {
                continue;
            }
            assignments.push(format!("[{column}]=?"));
            params.push(master_value(field, value));
        }
    }
    if assignments.is_empty() {
        return Ok(Json(json!({ "message": "No changes supplied." })));
    }
    let where_sql = definition
        .keys
        .iter()
        .map(|column| format!("LTRIM(RTRIM([{column}]))=?"))
        .collect::<Vec<_>>()
        .join(" AND ");
    for value in key_values {
        params.push(SqlParam::Str(value.to_string()));
    }
    state
        .db
        .execute(
            &format!(
                "UPDATE [{}] SET {} WHERE {where_sql}",
                definition.table,
                assignments.join(", ")
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "message": format!("{} record updated.", definition.label),
    })))
}

async fn master_delete(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path((name, key)): Path<(String, String)>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let definition = master_def(&name)?;
    let key_values: Vec<&str> = key.split('~').collect();
    if key_values.len() != definition.keys.len() {
        return Err(ApiError::bad_request("Invalid master record key."));
    }
    let where_sql = definition
        .keys
        .iter()
        .map(|column| format!("LTRIM(RTRIM([{column}]))=?"))
        .collect::<Vec<_>>()
        .join(" AND ");
    let params: Vec<SqlParam> = key_values
        .into_iter()
        .map(|value| SqlParam::Str(value.to_string()))
        .collect();
    state
        .db
        .execute(
            &format!("DELETE FROM [{}] WHERE {where_sql}", definition.table),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "message": format!("{} record deleted.", definition.label),
    })))
}

async fn label_settings(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let rows = state
        .db
        .query(
            "SELECT LableName, PageHeight, PageWidth, TopMargin, BottomMargin, \
             RightMargin, LeftMargin, NoOfColumns, ColumnSpace, NoOfRows, RowSpace \
             FROM m_lablespects ORDER BY LableName",
            &[],
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

async fn letter_number_settings(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let rows = state
        .db
        .query(
            "SELECT Name, Prefix, IsActive FROM AutoGenerate \
             WHERE Name NOT LIKE '%No' ORDER BY Name",
            &[],
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

async fn binding_type_settings(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let rows = state
        .db
        .query(
            "SELECT s_bind_cd AS code, s_bind_desc AS name \
             FROM s_bindpara ORDER BY s_bind_cd",
            &[],
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

async fn backup_info(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let row = state
        .db
        .query_one("SELECT @@SERVERNAME AS server, DB_NAME() AS [database]", &[])
        .await?;
    Ok(Json(row.unwrap_or_else(|| json!({}))))
}

async fn index_info(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let row = state
        .db
        .query_one(
            "SELECT DB_NAME() AS [database], \
             (SELECT COUNT(*) FROM sys.tables) AS [tables], \
             (SELECT COUNT(*) FROM sys.indexes i \
              JOIN sys.tables t ON t.object_id = i.object_id) AS [indexes]",
            &[],
        )
        .await?;
    Ok(Json(row.unwrap_or_else(|| json!({}))))
}

async fn images(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let rows = state
        .db
        .query(
            "SELECT ID, IName, Description, FilePath, \
             DATALENGTH(ImageData) AS ImageSize FROM ReportImage ORDER BY ID",
            &[],
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

fn decode_image_data(data: &str) -> Option<Vec<u8>> {
    let engine = base64::engine::general_purpose::STANDARD;
    let compact: String = data.chars().filter(|value| !value.is_whitespace()).collect();
    if let Ok(bytes) = engine.decode(&compact) {
        return Some(bytes);
    }
    let filtered: String = compact
        .chars()
        .filter(|value| {
            value.is_ascii_alphanumeric() || matches!(value, '+' | '/' | '=')
        })
        .collect();
    engine.decode(filtered).ok()
}

async fn upload_image(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let name = {
        let value = payload.get("name").map(text_of).unwrap_or_default();
        value.trim().to_string()
    };
    if name.is_empty() {
        return Err(ApiError::bad_request("Please enter an image name."));
    }
    let mut data = payload
        .get("data")
        .filter(|value| truthy(value))
        .map(text_of)
        .unwrap_or_default();
    if data.is_empty() {
        return Err(ApiError::bad_request("Please choose an image file."));
    }
    if let Some(index) = data.find(',') {
        data = data[index + 1..].to_string();
    }
    let blob = decode_image_data(&data)
        .ok_or_else(|| ApiError::bad_request("The image data is not valid."))?;
    if blob.len() > 8 * 1024 * 1024 {
        return Err(ApiError::bad_request("The image must be smaller than 8 MB."));
    }
    let mut conn = state.db.conn().await?;
    let next_id = int_of(&conn.scalar_or("SELECT ISNULL(MAX(ID),0) FROM ReportImage", &[], json!(0)).await?)
        + 1;
    let description: String = payload
        .get("description")
        .map(text_of)
        .unwrap_or_default()
        .chars()
        .take(200)
        .collect();
    let file_path: String = payload
        .get("filePath")
        .map(text_of)
        .unwrap_or_default()
        .chars()
        .take(255)
        .collect();
    let stored_name: String = name.chars().take(255).collect();
    conn.execute(
        "INSERT INTO ReportImage (ID, IName, Description, FilePath, ImageData) VALUES (?,?,?,?,?)",
        &[
            SqlParam::Int(next_id),
            SqlParam::Str(stored_name),
            SqlParam::Str(description),
            SqlParam::Str(file_path),
            SqlParam::Bytes(blob),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Image '{name}' uploaded."),
        "id": next_id,
    })))
}

async fn delete_image(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(image_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ReportImage WHERE ID=?",
                &[SqlParam::Int(image_id)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Image does not exist."));
    }
    conn.execute(
        "DELETE FROM ReportImage WHERE ID=?",
        &[SqlParam::Int(image_id)],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({ "message": "Image deleted." })))
}

async fn refresh_location_index(conn: &mut crate::db::Conn, rec_ids: &[Value]) -> ApiResult<()> {
    let mut seen: HashSet<i64> = HashSet::new();
    for value in rec_ids {
        if value.is_null() {
            continue;
        }
        let rec_id = int_of(value);
        if !seen.insert(rec_id) {
            continue;
        }
        conn.execute(
            "INSERT INTO Update_Index (RecID) VALUES (?)",
            &[SqlParam::Int(rec_id)],
        )
        .await?;
    }
    Ok(())
}

async fn reset_summary(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "999")?;
    let mut conn = state.db.conn().await?;
    let issues = int_of(&conn.scalar_or("SELECT COUNT(*) FROM t_issue", &[], json!(0)).await?);
    let reservations = int_of(&conn.scalar_or("SELECT COUNT(*) FROM t_reserve", &[], json!(0)).await?);
    let fines = int_of(&conn.scalar_or("SELECT COUNT(*) FROM t_memfine", &[], json!(0)).await?);
    let dues = int_of(&conn.scalar_or("SELECT COUNT(*) FROM t_memdue", &[], json!(0)).await?);
    Ok(Json(json!({
        "issues": issues,
        "reservations": reservations,
        "fines": fines,
        "dues": dues,
    })))
}

async fn reset_all(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "999")?;
    let confirm = payload
        .get("confirm")
        .map(text_of)
        .unwrap_or_default()
        .trim()
        .to_uppercase();
    if confirm != "RESET ALL" {
        return Err(ApiError::bad_request(
            "Type RESET ALL to confirm this operation.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let issue_rows = conn
        .query(
            &format!(
                "SELECT l.RecID FROM Location l WHERE LTRIM(RTRIM(l.Status)) IN ({RESET_STATUSES}) \
                 AND l.p852 IN (SELECT acc_no FROM t_issue)"
            ),
            &[],
        )
        .await?;
    if !issue_rows.is_empty() {
        conn.execute(
            &format!(
                "UPDATE Location SET Status='AV' WHERE LTRIM(RTRIM(Status)) IN ({RESET_STATUSES}) \
                 AND p852 IN (SELECT acc_no FROM t_issue)"
            ),
            &[],
        )
        .await?;
        let rec_ids: Vec<Value> = issue_rows
            .iter()
            .map(|row| row.get("RecID").cloned().unwrap_or(Value::Null))
            .collect();
        refresh_location_index(&mut conn, &rec_ids).await?;
    }
    conn.execute("DELETE FROM t_issue", &[]).await?;
    let reservation_rows = conn
        .query(
            "SELECT l.RecID FROM Location l WHERE LTRIM(RTRIM(l.Status))='IR' \
             AND l.RecID IN (SELECT record_no FROM t_reserve)",
            &[],
        )
        .await?;
    if !reservation_rows.is_empty() {
        conn.execute(
            "UPDATE Location SET Status='AV' WHERE LTRIM(RTRIM(Status))='IR' \
             AND RecID IN (SELECT record_no FROM t_reserve)",
            &[],
        )
        .await?;
        let rec_ids: Vec<Value> = reservation_rows
            .iter()
            .map(|row| row.get("RecID").cloned().unwrap_or(Value::Null))
            .collect();
        refresh_location_index(&mut conn, &rec_ids).await?;
    }
    conn.execute("DELETE FROM t_reserve", &[]).await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": "All circulation issues and reservations were reset.",
    })))
}

async fn member_reset_preview(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(code): Path<String>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let code = code.trim().to_string();
    let mut conn = state.db.conn().await?;
    let member = conn
        .query_one(
            "SELECT mem_cd, mem_firstnm, mem_lstnm, mem_id FROM m_member \
             WHERE mem_cd=? OR mem_id=?",
            &[SqlParam::Str(code.clone()), SqlParam::Str(code)],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("Member does not exist."))?;
    let member_code = text_of(member.get("mem_cd").unwrap_or(&Value::Null));
    let issues = conn
        .query(
            "SELECT acc_no, iss_dt, due_dt FROM t_issue WHERE mem_cd=?",
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
    let reservations = conn
        .query(
            "SELECT record_no, hold_dt FROM t_reserve WHERE mem_cd=?",
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
    let fines = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_memfine WHERE mem_cd=?",
                &[SqlParam::Str(member_code.clone())],
                json!(0),
            )
            .await?,
    );
    let dues = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_memdue WHERE mem_cd=?",
                &[SqlParam::Str(member_code)],
                json!(0),
            )
            .await?,
    );
    Ok(Json(json!({
        "member": member,
        "issues": issues,
        "reservations": reservations,
        "fines": fines,
        "dues": dues,
    })))
}

async fn member_reset(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(code): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    require_privilege(&user, "900")?;
    let confirm = payload
        .get("confirm")
        .map(text_of)
        .unwrap_or_default()
        .trim()
        .to_uppercase();
    if confirm != "RESET" {
        return Err(ApiError::bad_request("Type RESET to confirm this operation."));
    }
    let code = code.trim().to_string();
    let mut conn = state.db.conn().await?;
    let member = conn
        .query_one(
            "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?",
            &[SqlParam::Str(code.clone()), SqlParam::Str(code)],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("Member does not exist."))?;
    let member_code = text_of(member.get("mem_cd").unwrap_or(&Value::Null));
    let issue_count = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_issue WHERE mem_cd=?",
                &[SqlParam::Str(member_code.clone())],
                json!(0),
            )
            .await?,
    );
    let issue_rows = conn
        .query(
            &format!(
                "SELECT l.RecID FROM Location l WHERE LTRIM(RTRIM(l.Status)) IN ({RESET_STATUSES}) \
                 AND l.p852 IN (SELECT acc_no FROM t_issue WHERE mem_cd=?)"
            ),
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
    if !issue_rows.is_empty() {
        conn.execute(
            &format!(
                "UPDATE Location SET Status='AV' WHERE LTRIM(RTRIM(Status)) IN ({RESET_STATUSES}) \
                 AND p852 IN (SELECT acc_no FROM t_issue WHERE mem_cd=?)"
            ),
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
        let rec_ids: Vec<Value> = issue_rows
            .iter()
            .map(|row| row.get("RecID").cloned().unwrap_or(Value::Null))
            .collect();
        refresh_location_index(&mut conn, &rec_ids).await?;
    }
    conn.execute(
        "DELETE FROM t_issue WHERE mem_cd=?",
        &[SqlParam::Str(member_code.clone())],
    )
    .await?;
    let reservation_count = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_reserve WHERE mem_cd=?",
                &[SqlParam::Str(member_code.clone())],
                json!(0),
            )
            .await?,
    );
    let reservation_rows = conn
        .query(
            "SELECT l.RecID FROM Location l WHERE LTRIM(RTRIM(l.Status))='IR' \
             AND l.RecID IN (SELECT record_no FROM t_reserve WHERE mem_cd=?)",
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
    if !reservation_rows.is_empty() {
        conn.execute(
            "UPDATE Location SET Status='AV' WHERE LTRIM(RTRIM(Status))='IR' \
             AND RecID IN (SELECT record_no FROM t_reserve WHERE mem_cd=?)",
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
        let rec_ids: Vec<Value> = reservation_rows
            .iter()
            .map(|row| row.get("RecID").cloned().unwrap_or(Value::Null))
            .collect();
        refresh_location_index(&mut conn, &rec_ids).await?;
    }
    conn.execute(
        "DELETE FROM t_reserve WHERE mem_cd=?",
        &[SqlParam::Str(member_code.clone())],
    )
    .await?;
    conn.execute(
        "DELETE FROM t_memdue WHERE mem_cd=?",
        &[SqlParam::Str(member_code.clone())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!(
            "Transactions reset for {}: {} issue(s), {} reservation(s).",
            member_code, issue_count, reservation_count
        ),
    })))
}
