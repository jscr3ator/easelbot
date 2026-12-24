package com.easelbot.app

import android.app.Application
import android.os.Build
import com.easelbot.app.link.*

fun provideLinks(app: Application): Links = RelayLinks(PhoneVault(app), Build.MODEL ?: "Phone")
const val demo = false
