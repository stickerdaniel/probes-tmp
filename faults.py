B='apps/desktop/src-tauri/src/'
U=B+'updating.rs'; C=B+'update.rs'; R=B+'releases.rs'; K=B+'comeback.rs'; T='apps/desktop/crates/trust/src/lib.rs'
F={
 'the timer never fires':(U,'is_none_or(|left| left == 0 || left > DAY)','is_none_or(|_| false)'),
 'a clock that was set back stops the timer':(U,' || left > DAY',''),
 'a cut download is tried again each hour':(U,'AFTER_CUTS[self.cuts.min(AFTER_CUTS.len() - 1)]','AFTER_CUTS[0]'),
 'a check without an answer waits a day':(U,'            self.next = now + HOUR;\n',''),
 'the notification comes twice':(U,'        if self.diary.told.as_ref() == Some(version) {\n            return None;\n        }\n',''),
 'the notification after three days never comes':(U,'now.saturating_sub(*at) >= TOLD_AFTER','now.saturating_sub(*at) >= 300 * TOLD_AFTER'),
 'the three days start again':(U,' if self.diary.ready.as_ref().is_none_or(|(ready, _)| ready != version)',''),
 'the diary is not kept':(U,'durable(&self.diary, &bytes)','durable(&self.diary.with_extension("other"), &bytes)'),
 'a week without an answer stays silent':(U,'OVERDUE_AFTER: u64 = 7 * DAY','OVERDUE_AFTER: u64 = 700 * DAY'),
 'a click without internet says nothing':(U,'Applied::Deferred => Row::Ready { version, unreached: true }','Applied::Deferred => Row::Ready { version, unreached: false }'),
 'a second click installs twice':(U,'if !self.wanted.swap(true, Ordering::SeqCst)','if self.wanted.swap(true, Ordering::SeqCst) || true'),
 'a click that changed nothing leaves the button off':(U,'            self.attempt().await;\n            self.answer();','            self.attempt().await;'),
 'the package is downloaded again each day':(C,'known.as_deref().map_or(Download::Always, Download::Unless)','known.as_deref().map_or(Download::Always, |_| Download::Always)'),
 'a damaged package that is here counts as whole':(C,"self.kept(DIGEST)? == digest && self.kept(KEY)?","self.kept(DIGEST).is_some() && self.kept(KEY)?"),
 'a full disk is reported as damaged':(C,'Refusal::Full => Phase::Space','Refusal::Full => Phase::Integrity'),
 'a full disk is not seen in the library':(R,'if files().any(is_full)','if false && files().any(is_full)'),
 'a changed package counts as a bad network':(R,'tough::error::Error::HashMismatch { .. } | ',''),
 'a third attempt':(C,'AUTOMATIC_ATTEMPTS: usize = 2','AUTOMATIC_ATTEMPTS: usize = 3'),
 'the second attempt follows at once':(C,'Duration::from_hours(24)','Duration::from_hours(0)'),
 'an attempt of a person uses up an automatic one':(C,'attempts.iter().filter(|attempt| attempt.automatic).count()','attempts.len()'),
 'the count is lost with the process':(C,'        if self.record(&attempts).is_err() {\n            return Applied::Deferred;\n        }\n        let Some(held)','        let Some(held)'),
 'the start waits without a limit':(C,'timeout_at(deadline, prepared)','timeout_at(deadline + Duration::from_secs(3600), prepared)'),
 'the signed list is not asked again':(C,'Ok(selected) if selected.sha256 == digest => {}','Ok(_) => {}\n            Ok(selected) if selected.sha256 == digest => {}'),
 'a stopped version is installed':(C,'Ok(None) => return Err(self.discarded(Applied::Withdrawn)),','Ok(None) => cached.clone(),'),
 'Linux downloads the package':(C,'Host::Deb => false','Host::Deb => true'),
 'the way back is read twice':(K,'        fs::remove_file(&path).ok()?;\n',''),
 'an old way back counts':(K,'Duration::from_mins(10)','Duration::from_mins(1000)'),
 'the library downloads what nobody wants':(T,'download == Download::Never || ',''),
}
APP=('-p','ownmcp','--bin','ownmcp','--','update','updating','releases','comeback')
F={name:(*fault,*(('-p','ownmcp-trust','--test','drills') if fault[0]==T else APP)) for name,fault in F.items()}
