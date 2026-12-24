package com.easelbot.app

import android.app.Application
import android.os.Build
import com.easelbot.app.link.*

// Invented computers, or with -Psite=http://127.0.0.1:PORT a real relay on this desk.
fun provideLinks(app: Application): Links = if (BuildConfig.SITE.isEmpty()) FakeLinks(app) else RelayLinks(PhoneVault(app), Build.MODEL ?: "Phone", BuildConfig.SITE)
val demo = BuildConfig.SITE.isEmpty()
