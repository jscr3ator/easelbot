package com.easelbot.app

import android.app.Application
import androidx.compose.runtime.*
import java.net.HttpURLConnection
import java.net.URL

private val version=Regex("""\d{1,4}\.\d{1,4}\.\d{1,4}""")
/** The version in the answer from easelbot.com, if it is newer than this one. Anything that isn't a plain version is ignored. */
fun newer(answer: String, here: String): String? {
    val there=Regex(""""version"\s*:\s*"([^"]*)"""").find(answer)?.groupValues?.get(1)?.takeIf { version.matches(it) } ?: return null
    if(!version.matches(here)) return null
    val (a,b)=listOf(there,here).map { it.split(".").map(String::toInt) }
    return there.takeIf { a.zip(b).firstOrNull { (x,y) -> x!=y }?.let { (x,y) -> x>y }==true }
}
/** The address is always made here and never taken from the answer. */
fun download(version: String)="https://github.com/jscr3ator/easelbot/releases/download/android-v$version/Easelbot-Android.apk"

/** Asks easelbot.com for the newest version when the app opens. It only tells; the person decides, and Android asks before it installs. */
class Updates(private val app: Application) {
    private val prefs=app.getSharedPreferences("update",0)
    private var asked=0L
    private val here get()=app.packageManager.getPackageInfo(app.packageName,0).versionName.orEmpty()
    /** Call it away from the main thread. Looks at most once an hour, so that coming back to the app costs nothing. */
    fun look(): String? {
        val now=android.os.SystemClock.elapsedRealtime()
        if(BuildConfig.DEBUG || asked!=0L && now-asked<3600000) return null
        return try {
            val line=URL("https://easelbot.com/android.json").openConnection() as HttpURLConnection
            line.connectTimeout=10000; line.readTimeout=10000; line.instanceFollowRedirects=false; line.useCaches=false
            try {
                if(line.responseCode!=200) null
                else {
                    val some=ByteArray(1000); var n=0
                    line.inputStream.use { while(n<some.size) { val r=it.read(some,n,some.size-n); if(r<0) break; n+=r } }
                    asked=now
                    newer(String(some,0,n),here)
                }
            } finally { line.disconnect() }
        } catch(_: java.io.IOException) { null }
    }
    fun quiet(version: String)=prefs.getString("later",null)==version
    fun later(version: String) { prefs.edit().putString("later",version).apply() }
}
@Composable fun UpdateSheet(version: String, get: ()->Unit, later: ()->Unit) {
    Sheet("Update available",later) {
        Words("Easelbot $version is ready. It downloads in your browser. Open the file and Android asks before it installs. Your computers stay connected.")
        Gap(18)
        Action("Update",action=get)
        TextAction("Not now",later)
    }
}
