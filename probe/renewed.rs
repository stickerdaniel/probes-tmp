#[path = "../src/accessibility.rs"]
mod accessibility;
use gtk::prelude::*;
use std::io::BufRead;
use webkit2gtk::{LoadEvent, WebViewExt};

fn main() {
    gtk::init().expect("GTK starts");
    if std::env::var_os("UNGUARDED").is_none() {
        accessibility::guard_the_bridge();
    }
    let window = gtk::Window::new(gtk::WindowType::Toplevel);
    let view = webkit2gtk::WebView::new();
    window.add(&view);
    view.connect_load_changed(|_, event| {
        if event == LoadEvent::Finished {
            println!("loaded");
        }
    });
    view.load_html("<h1>Hello</h1><button>Press</button>", None);
    window.show_all();
    let (sender, lines) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines().map_while(Result::ok) {
            let _ = sender.send(line);
        }
    });
    gtk::glib::timeout_add_local(std::time::Duration::from_millis(50), move || {
        for line in lines.try_iter() {
            match line.as_str() {
                "renew" => {
                    view.terminate_web_process();
                    view.load_html("<h1>Again</h1><button>Press</button>", None);
                }
                _ => gtk::main_quit(),
            }
        }
        gtk::glib::ControlFlow::Continue
    });
    gtk::main();
    println!("ended well");
}
