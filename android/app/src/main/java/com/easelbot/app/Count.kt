package com.easelbot.app

import android.app.Application
import java.net.HttpURLConnection
import java.net.URL
import java.time.*
import java.time.temporal.TemporalAdjusters

/** What easelbot.com hears once a day, so we know how many people there are. Never a name, an ID or anything about the work. */
data class Used(val today: LocalDate, val first: Boolean, val week: Boolean, val month: Boolean) {
    fun body(version: String)="""{"on":"android","version":"$version","first":$first,"week":$week,"month":$month}"""
}
fun used(last: LocalDate?, today: LocalDate): Used? {
    if(last==today) return null
    fun monday(d: LocalDate)=d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    return Used(today,last==null,last==null || monday(last)!=monday(today),last==null || YearMonth.from(last)!=YearMonth.from(today))
}
class Count(private val app: Application) {
    private val prefs=app.getSharedPreferences("count",0)
    var on: Boolean
        get()=prefs.getBoolean("on",true)
        set(value) { prefs.edit().putBoolean("on",value).apply() }
    /** Only the released app counts. Call it away from the main thread. */
    fun say() {
        if(BuildConfig.DEBUG || !on) return
        val news=used(prefs.getString("last",null)?.let { runCatching { LocalDate.parse(it) }.getOrNull() },LocalDate.now(ZoneOffset.UTC)) ?: return
        try {
            val version=app.packageManager.getPackageInfo(app.packageName,0).versionName.orEmpty()
            val body=news.body(version).toByteArray()
            val line=URL("https://easelbot.com/count").openConnection() as HttpURLConnection
            line.requestMethod="POST"; line.connectTimeout=10000; line.readTimeout=10000; line.doOutput=true
            line.instanceFollowRedirects=false
            line.setRequestProperty("Content-Type","application/json"); line.setFixedLengthStreamingMode(body.size)
            try {
                line.outputStream.use { it.write(body) }
                if(line.responseCode==204) prefs.edit().putString("last",news.today.toString()).apply()
            } finally { line.disconnect() }
        } catch(_: java.io.IOException) { /* tomorrow is another day */ }
    }
}
