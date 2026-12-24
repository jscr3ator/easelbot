package com.easelbot.app

import kotlinx.serialization.json.*

val folders=parse("""{"folders":[{"id":"studio","name":"Studio"},{"id":"personal","name":"Personal"},{"id":"travel","name":"Travel"}]}""")!!.list("folders")
private val samples=listOf(
    listOf("Saturday market","Draw a poster for our Saturday market.","Try yellow tomatoes.","Use warm red tomatoes and keep the hours easy to spot.","The **red fruit** carries the headline. The hours are under the title."),
    listOf("Cascades guide","Make a guide to the Cascades.","Use a printmaking style.","Feature a walk we can do with kids.","I narrowed it down to **two walks**. The lake path is flatter."),
    listOf("Studio recordings","Design a record sleeve.","Try a spiral.","Put the tracks in order on the back.","The cover is ready. I need the **track list** for the other side."),
    listOf("Sprig flower shop","Make a shop for my little flower stall.","Let one flower fill the page.","Make the headline shorter and warmer.","I went with **Flowers on your doorstep**.\n\n- A single bloom fills the right side.\n- The name stays legible on phones."),
    listOf("Hotel Nocturne","Build a booking page.","Make it feel like an old film.","Add the room prices from my notes.","The **night scene** is in place. I couldn’t find the new prices."),
    listOf("Low Tide","Sketch a home page for our studio.","Make the shoreline softer.","Use evening light.","The sky now fades into **peach**. The sun sits between the cliffs."),
    listOf("A field guide to the birds that come back to our neighbourhood every winter","Organise my bird counts.","Group visits by habitat.","Write up our winter walk.","**Nine species** returned. I added a short section on what to look for next."),
    listOf("Lantern cave","Make a text adventure.","Add a hidden room.","Show me what a player sees at the fork.","You can now **follow the glow** or head back. I tested both paths."),
    listOf("Tern speaker","Make a product page for a small speaker.","Try a few colours.","Compare four finishes and test the phone layout.","I kept the **white shell**. The orange dial makes it easier to see where to turn."),
    listOf("Blue finish","Try blue.","Keep the dark dial.","Show the final blue.","The **blue** is a little deeper."),
    listOf("Green finish","Try green.","Change the dial.","Use yellow.","The yellow dial is **easier to find**."),
    listOf("Grey finish","Try grey.","Keep it light.","Try a warmer dial.","The **orange dial** stands out."),
    listOf("Tangerine","Try orange.","Make it brighter.","Use black details.","I used **charcoal** for the dial.")
)
val sampleCount=samples.size
private val shots=listOf(listOf(20,5,1),listOf(21,22,2),listOf(23,24,3),listOf(25,26,4),listOf(27,28,6),listOf(29,30,7),
    emptyList(),emptyList(),listOf(15,14,9),listOf(10,10,10),listOf(11,11,11),listOf(12,12,12),listOf(13,13,13))
fun exampleBoard(n: Int, phase: Int=1): Obj {
    val sample=samples[n-1]
    val question=when(n) { 2 -> request; 3 -> permission; else -> null }
    val state=when { n==5 -> "failed"; question!=null || n==1 && phase<4 -> "working"; else -> "done" }
    val steps=listOf("Sketch the layout","Drawing the tomatoes","Checking the lettering","Get it ready to print")
    val model=sampleModels.list("models")[(n-1)%3]
    val updated=1798135200000L-listOf(5,600,1500,45,3100,3200,100,1700,20,25,26,27,28)[n-1]*60000L
    val pics=shots[n-1]
    return buildJsonObject {
        put("id",sampleId(n)); put("title",sample.first()); put("updated",updated)
        put("folder",when(n) { 2,5,6 -> "travel"; 7,8 -> "personal"; else -> "studio" })
        put("status",state); put("by",model.s("from")); put("model",model); put("think","medium")
        if(n==4) putJsonArray("followups") { add("Add delivery dates"); add("Show the bouquets") }
        if(n>9) put("helps",sampleId(9))
        if(n==9) putJsonArray("team") { for(i in 10..13) addJsonObject {
            put("board",sampleId(i)); put("id","h$i"); put("name",listOf("Moss","Kite","Sol","Pip")[i-10])
            put("state","in"); put("at",updated-50000); put("when",updated)
        } }
        if(n==5) put("error","I couldn’t find the room prices.")
        if(n==1 && phase<4) putJsonObject("live") { put("line",steps[phase]) }
        putJsonArray("frames") {
            pics.forEachIndexed { i,num -> addJsonObject {
                put("turn","t$i"); put("at",updated-(2-i)*5400000L-10000); put("shot",samplePic(num))
            } }
        }
        putJsonArray("asks") { if(question!=null) add(question) }
        putJsonArray("turns") {
            repeat(3) { i -> addJsonObject {
                val t=updated-(2-i)*5400000L-60000
                put("id","t$i"); put("at",t); put("ai",model.s("from")); put("text",sample[i+1])
                putJsonObject("who") { put("name",listOf("Designer","Guide","Producer","Florist","Editor","Illustrator","Researcher","Builder","Builder","Moss","Kite","Sol","Pip")[n-1]) }
                if(n==1 && i==2) putJsonArray("plan") { steps.forEachIndexed { j,s -> addJsonObject {
                    put("text",s); put("state",if (j<phase) "done" else if (j==phase) "now" else "next")
                } } }
                if(i<2 || state=="done" || question!=null) {
                    put("took",60000)
                    put("reply",when(i) {
                        0 -> if(n>9) sample.last() else "Here’s a first pass at **${sample.first()}**."
                        1 -> when(n) { 1 -> "I tried **golden tomatoes** against a cream background."; 9 -> "I enlarged the **headline** for phones."; 7 -> "I grouped sightings by **woodland** and **water**."; 8 -> "Look for the **blue light** by the stairs."; else -> "I saved the **first version** so you can compare them." }
                        else -> sample.last()
                    })
                }
                putJsonArray("trail") {
                    if(n==7) addJsonObject {
                        put("kind","file"); put("path","winter.md"); put("op","write"); put("at",t+10000)
                        put("text","# Winter visitors\nDecember • Walk ${i+1}\n\n## At the water’s edge\nThe first **kingfisher** arrived just before eight. We saw four teal near the reeds.\n\n## Under the alders\nListen for the quiet tapping of the downy woodpecker.\n\n- Bring binoculars\n- Return at low tide")
                    } else if(n==8) {
                        addJsonObject { put("kind","file"); put("path","lantern.py"); put("op","edit"); put("at",t+4000) }
                        addJsonObject {
                            put("kind","run"); put("command","python3 lantern.py"); put("at",t+30000)
                            put("out","LANTERN CAVE   /   ROOM 0${i+1}\n\nA light flickers in the mist.\nYou have 3 matches left.\n\n[1] Follow the glow\n[2] Climb back up\n\nYour move › ")
                        }
                    } else {
                        addJsonObject { put("kind","file"); put("path","index.html"); put("op","edit"); put("at",t+4000)
                            put("text","<link rel=stylesheet href='style.css'>\n<h1>${sample.first()}</h1>\n<img src='cover.png'>") }
                        addJsonObject { put("kind","file"); put("path","style.css"); put("op","edit"); put("at",t+8000)
                            put("old","h1 { font-size: 36px }"); put("text","h1 { font-size: 48px }") }
                        addJsonObject { put("kind","file"); put("path","cover.png"); put("op","write"); put("at",t+14000); put("shot",samplePic(pics[i])) }
                        addJsonObject { put("kind","page"); put("url","http://localhost/"); put("at",t+30000); put("shot",samplePic(pics[i])) }
                    }
                }
            } }
        }
    }
}

/** A job with many steps, like a real one: pages it looked at, commands it ran and the result. */
fun longJob(steps: Int,turns: Int=1): Board = buildJsonObject {
    put("id",sampleId(1)); put("title","F1 leaderboard"); put("updated",1798135200000L); put("status","done")
    putJsonArray("turns") { repeat(turns) { n -> addJsonObject {
        val at=1798135200000L-(turns-n)*3600000L
        put("id","t$n"); put("at",at); put("text",if(turns==1) "Make an F1 leaderboard" else "Change number ${n+1}"); put("reply","The leaderboard is ready."); put("took",900000)
        putJsonArray("trail") { repeat(steps) { i -> addJsonObject {
            put("at",at+i*5000L)
            if(i%3==0) { put("kind","page"); put("url","https://example.com/$i"); put("shot",samplePic(20+i%11)) }
            else { put("kind","run"); put("command","python3 step$i.py"); put("out","Step $i\nready") }
        } } }
    } } }
    putJsonArray("frames") { repeat(turns) { n -> addJsonObject { put("turn","t$n"); put("at",1798135200000L-(turns-n)*3600000L+800000); put("shot",samplePic(9)) } } }
}.board()!!
