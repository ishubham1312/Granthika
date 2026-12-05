#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backend;

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{
    window::Color, Emitter, LogicalSize, Size, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};

const LOGIN_WIDTH: f64 = 380.0;
const LOGIN_HEIGHT: f64 = 580.0;
const MAIN_MIN_WIDTH: f64 = 720.0;
const MAIN_MIN_HEIGHT: f64 = 520.0;
const MAIN_WIDTH: f64 = 1200.0;
const MAIN_HEIGHT: f64 = 760.0;

static MAXIMIZED: AtomicBool = AtomicBool::new(false);

const SHIM: &str = r#"
(function () {
  var BASE = "http://127.0.0.1:__PORT__";
  function invoke(command, args) {
    return window.__TAURI__.core.invoke(command, args);
  }
  window.soul = {
    isElectron: true,
    apiBase: function () { return Promise.resolve(BASE); },
    mainMode: function () { return invoke("soul_main_mode"); },
    loginMode: function () { return invoke("soul_login_mode"); },
    quit: function () { return invoke("soul_quit"); },
    minimize: function () { return invoke("soul_minimize"); },
    maximize: function () { return invoke("soul_maximize"); },
    close: function () { return invoke("soul_close"); },
    isMaximized: function () { return invoke("soul_is_maximized"); },
    onMaximizedChange: function (callback) {
      var disposed = false;
      var unlisten = null;
      window.__TAURI__.event
        .listen("soul:maximized-changed", function (event) {
          callback(Boolean(event.payload));
        })
        .then(function (stop) {
          if (disposed) stop();
          else unlisten = stop;
        });
      return function () {
        disposed = true;
        if (unlisten) unlisten();
      };
    }
  };

  function isControl(target) {
    return Boolean(
      target &&
        target.closest &&
        target.closest(".titlebar-controls,button,input,select,textarea,a")
    );
  }

  var pressed = null;
  document.addEventListener("mousedown", function (event) {
    if (event.button !== 0) return;
    if (!event.target || !event.target.closest || !event.target.closest(".app-titlebar")) return;
    if (isControl(event.target) || event.detail > 1) {
      pressed = null;
      return;
    }
    pressed = { x: event.screenX, y: event.screenY };
  });
  document.addEventListener("mousemove", function (event) {
    if (!pressed) return;
    if (Math.abs(event.screenX - pressed.x) > 3 || Math.abs(event.screenY - pressed.y) > 3) {
      pressed = null;
      try {
        invoke("soul_start_dragging");
      } catch (error) {
        // Window API not ready; ignore.
      }
    }
  });
  document.addEventListener("mouseup", function () {
    pressed = null;
  });
})();
"#;

fn set_size(window: &WebviewWindow, width: f64, height: f64) -> tauri::Result<()> {
    window.set_size(Size::Logical(LogicalSize::new(width, height)))
}

fn set_min_size(window: &WebviewWindow, width: f64, height: f64) -> tauri::Result<()> {
    window.set_min_size(Some(Size::Logical(LogicalSize::new(width, height))))
}

fn set_max_size(window: &WebviewWindow, width: f64, height: f64) -> tauri::Result<()> {
    window.set_max_size(Some(Size::Logical(LogicalSize::new(width, height))))
}

fn clear_max_size(window: &WebviewWindow) -> tauri::Result<()> {
    window.set_max_size(None::<Size>)
}

fn notify_maximized(window: &WebviewWindow, maximized: bool) {
    MAXIMIZED.store(maximized, Ordering::SeqCst);
    let _ = window.emit("soul:maximized-changed", maximized);
}

fn apply_login_mode(window: &WebviewWindow) -> tauri::Result<()> {
    window.unmaximize()?;
    window.set_resizable(false)?;
    window.set_maximizable(false)?;
    set_min_size(window, LOGIN_WIDTH, LOGIN_HEIGHT)?;
    set_max_size(window, LOGIN_WIDTH, LOGIN_HEIGHT)?;
    set_size(window, LOGIN_WIDTH, LOGIN_HEIGHT)?;
    window.center()?;
    window.set_title("Login Form")?;
    notify_maximized(window, false);
    Ok(())
}

fn apply_main_mode(window: &WebviewWindow) -> tauri::Result<()> {
    let monitor = window.current_monitor()?;
    let (mut width, mut height) = (MAIN_WIDTH, MAIN_HEIGHT);
    if let Some(monitor) = monitor {
        let scale = monitor.scale_factor();
        let area = monitor.work_area();
        let available_width = area.size.width as f64 / scale;
        let available_height = area.size.height as f64 / scale;
        width = width.min(available_width);
        height = height.min(available_height);
    }
    window.unmaximize()?;
    clear_max_size(window)?;
    window.set_resizable(true)?;
    window.set_maximizable(true)?;
    set_min_size(window, MAIN_MIN_WIDTH, MAIN_MIN_HEIGHT)?;
    set_size(window, width, height)?;
    window.center()?;
    window.set_title("Granthika")?;
    window.maximize()?;
    notify_maximized(window, true);
    Ok(())
}

#[tauri::command]
fn soul_main_mode(window: WebviewWindow) -> Result<(), String> {
    apply_main_mode(&window).map_err(|error| error.to_string())
}

#[tauri::command]
fn soul_login_mode(window: WebviewWindow) -> Result<(), String> {
    apply_login_mode(&window).map_err(|error| error.to_string())
}

#[tauri::command]
fn soul_minimize(window: WebviewWindow) -> Result<(), String> {
    window.minimize().map_err(|error| error.to_string())
}

#[tauri::command]
fn soul_start_dragging(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|error| error.to_string())
}

#[tauri::command]
fn soul_maximize(window: WebviewWindow) -> Result<(), String> {
    let maximized = window.is_maximized().map_err(|error| error.to_string())?;
    if maximized {
        window.unmaximize().map_err(|error| error.to_string())?;
    } else {
        window.maximize().map_err(|error| error.to_string())?;
    }
    notify_maximized(&window, !maximized);
    Ok(())
}

#[tauri::command]
fn soul_close(window: WebviewWindow) -> Result<(), String> {
    window.close().map_err(|error| error.to_string())
}

#[tauri::command]
fn soul_is_maximized(window: WebviewWindow) -> Result<bool, String> {
    window.is_maximized().map_err(|error| error.to_string())
}

#[tauri::command]
fn soul_quit(app: tauri::AppHandle) {
    app.exit(0);
}

fn apply_low_memory_hint(window: &WebviewWindow) {
    #[cfg(windows)]
    {
        let _ = window.with_webview(|platform| {
            use webview2_com::Microsoft::Web::WebView2::Win32::{
                ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
            };
            use windows_core::Interface;
            unsafe {
                if let Ok(core) = platform.controller().CoreWebView2() {
                    if let Ok(wv19) = core.cast::<ICoreWebView2_19>() {
                        let _ = wv19.SetMemoryUsageTargetLevel(
                            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
                        );
                    }
                }
            }
        });
    }
    #[cfg(not(windows))]
    let _ = window;
}

const WEBVIEW2_LEAN_ARGS: &str = concat!(
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,",
    "Translate,OptimizationHints,MediaRouter,PaintHolding,",
    "SpareRendererForSitePerProcess,CalculateNativeWinOcclusion ",
    "--in-process-gpu ",
    "--renderer-process-limit=1 ",
    "--disable-extensions ",
    "--disable-background-networking ",
    "--disable-sync ",
    "--no-pings ",
    "--disable-default-apps ",
    "--disable-gpu-shader-disk-cache ",
    "--disk-cache-size=1048576 ",
    "--media-cache-size=1 ",
    "--js-flags=--max-old-space-size=48"
);

fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "granthika_app=info,granthika_server=info,tower_http=warn".into()),
        )
        .init();

    let port = backend::start();
    tracing::info!("Granthika UI bridge uses http://127.0.0.1:{port}");

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            soul_main_mode,
            soul_login_mode,
            soul_minimize,
            soul_start_dragging,
            soul_maximize,
            soul_close,
            soul_is_maximized,
            soul_quit
        ])
        .setup(move |app| {
            let mut script = SHIM.replace("__PORT__", &port.to_string());
            if let Ok(token) = std::env::var("GRANTHIKA_DEV_TOKEN") {
                script.push_str(&format!(
                    "\ntry{{sessionStorage.setItem('soul.token',{token:?});}}catch(e){{}}\n"
                ));
            }
            let window = WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::App("index.html".into()),
            )
            .title("Granthika")
            .background_color(Color(17, 23, 37, 255))
            .inner_size(LOGIN_WIDTH, LOGIN_HEIGHT)
            .min_inner_size(LOGIN_WIDTH, LOGIN_HEIGHT)
            .max_inner_size(LOGIN_WIDTH, LOGIN_HEIGHT)
            .resizable(false)
            .maximizable(false)
            .decorations(false)
            .shadow(false)
            .center()
            .additional_browser_args(WEBVIEW2_LEAN_ARGS)
            .initialization_script(&script)
            .build()?;
            apply_low_memory_hint(&window);
            window.set_focus().ok();
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Resized(_) = event {
                if let Ok(maximized) = window.is_maximized() {
                    if MAXIMIZED.swap(maximized, Ordering::SeqCst) != maximized {
                        let _ = window.emit("soul:maximized-changed", maximized);
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Granthika");
}
