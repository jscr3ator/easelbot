package com.easelbot.app

import org.junit.*
import org.junit.Assert.*
import com.easelbot.app.link.*
import kotlinx.serialization.json.*

class ProtocolTest {
    private val board = exampleBoard(1).board()!!
    @Test fun onePhoneCountsOncePerDayWithoutSayingWho() {
        fun d(s: String)=java.time.LocalDate.parse(s)
        assertNull(used(d("2026-12-24"),d("2026-12-24")))
        assertEquals(Used(d("2026-12-24"),true,true,true),used(null,d("2026-12-24")))
        assertEquals(Used(d("2026-12-27"),false,false,false),used(d("2026-12-24"),d("2026-12-27")))
        assertEquals(Used(d("2026-12-28"),false,true,false),used(d("2026-12-27"),d("2026-12-28")))
        assertEquals(Used(d("2027-01-01"),false,false,true),used(d("2026-12-31"),d("2027-01-01")))
        assertEquals("""{"on":"android","version":"1.0.0","first":true,"week":true,"month":true}""",used(null,d("2026-12-24"))!!.body("1.0.0"))
    }
    @Test fun onlyARealNewerVersionIsOffered() {
        fun v(s: String)="""{"version":"$s"}"""
        assertEquals("1.0.3",newer(v("1.0.3"),"1.0.2")); assertEquals("1.0.10",newer(v("1.0.10"),"1.0.9")); assertEquals("2.0.0",newer(v("2.0.0"),"1.9.9"))
        for(old in listOf("1.0.2","1.0.1","0.9.9")) assertNull(newer(v(old),"1.0.2"))
        for(bad in listOf("","1.0","1.0.3/../../evil","https://x.example","1.0.3-beta","99999.0.0","-1.0.3")) assertNull(newer(v(bad),"1.0.2"))
        for(bad in listOf("","null","<html>1.0.3</html>","[]","""{"version":3}""")) assertNull(newer(bad,"1.0.2"))
        assertEquals("https://github.com/jscr3ator/easelbot/releases/download/android-v1.0.3/Easelbot-Android.apk",download("1.0.3"))
    }
    @Test fun unknownDataCannotBecomeAPermission() {
        for(bad in listOf("","{","[]","null","42","false")) assertNull(parse(bad))
        for(type in listOf("true","1234","[]","{}","null","[true,1,null,[]]")) {
            val json=parse("""{"id":"0000000000000001","title":$type,"asks":$type,"turns":[{"text":$type,"plan":$type,"trail":$type}],"live":$type,"frames":[{"shot":$type}],"items":$type}""")!!
            assertNull(json.board()!!.shot)
            assertEquals("Untitled canvas",json.board()!!.title)
            assertEquals(Library(),Library().news(json))
        }
        assertNull("../../private".picture())
        assertNull("xyz".boardId())
    }
    @Test fun stripProgramOutput() {
        assertEquals("Ready", ("Ready\n"+96.toChar().toString().repeat(3)+"js\nthrow 1").plain())
        assertEquals("", """{"tool":"read"}""".plain())
        assertEquals("", "const x = 2".plain())
        assertEquals("All done","Now: Finding files\n**All done**".plain())
    }
    @Test fun orderedBatches() {
        val state=Library(listOf(board))
        val next=state.news(parse("""{"type":"many","list":[null,{"type":"unknown"},{"type":"gone","id":"${board.id}"},{"type":"board","board":${exampleBoard(1)}},{"type":"live","id":"${board.id}","live":{"line":"Checking the print"}}]}""")!!)
        assertEquals("Checking the print",next.boards.single().line)
        assertEquals(2,next.boards.single().part)
        val revoked=next.news(parse("""{"type":"many","list":[{"type":"revoked"},{"type":"board","board":${exampleBoard(2)}}]}""")!!)
        assertTrue(revoked.revoked)
        assertTrue(revoked.boards.isEmpty())
        assertEquals(Role.WATCH,revoked.role)
    }
    @Test fun roleMatrix() {
        for(role in Role.entries) {
            assertEquals(role==Role.OWN, role.mayAnswer())
            assertEquals(role==Role.OWN, role.mayAsk(null))
            assertEquals(role==Role.OWN, role.mayAsk(board.copy(free=true)))
            assertEquals(role in setOf(Role.OWN, Role.ASK), role.mayStop())
            assertEquals(role in setOf(Role.OWN, Role.ASK), role.mayAsk(board))
            assertEquals(role in setOf(Role.COMMENT,Role.BRING), role.commentsOnly(board))
        }
        assertEquals(Role.WATCH,snapshot(parse("""{"me":{"role":"unknown"},"boards":[]}""")!!,Role.OWN).role)
        assertEquals(Role.WATCH,snapshot(parse("""{"me":{"role":"own"},"boards":[]}""")!!,Role.WATCH).role)
    }
    @Test fun draftFields() {
        val draft=Draft("  A web page ",samplePic(2),models(sampleModels).first(),"high","designer")
        val own=draft.body(true,true)
        assertEquals("A web page",own.s("text"))
        assertEquals("designer",own.s("who"))
        assertEquals("claude-code/sonnet",own.obj("model").modelKey())
        assertEquals("high",own.s("think"))
        assertEquals(samplePic(2),own.list("attached").single().s("upload"))
        assertEquals(setOf("text","attached"),draft.body(false,false).keys)
    }
    @Test fun staleAndHiddenWork() {
        assertNull(Obj(exampleBoard(1)+("archived" to JsonPrimitive(true))).board())
        val done=exampleBoard(4).board()!!
        val next=Library(listOf(done)).news(parse("""{"type":"live","id":"${done.id}","live":{"line":"Working"}}""")!!)
        assertEquals(done,next.boards.single())
        assertEquals("Needs you",exampleBoard(2).board()!!.state)
    }
}
