// A made-up notebook, only added when someone asks for the example: id, the page it sits under, its words, and the page it was “found” for.
export const pages = [
  ['example-vinyl', '', '# App for vinyl collectors\n\nYou stand in a record shop and can’t remember if you already own it. That’s the whole problem.\n\n## What it does\n\n- Scan a sleeve, see if it’s on your shelf\n- Keep a wish list, with [[example-price]] when something gets cheaper\n\n## Next\n\n- [x] Write down who it’s for: [[example-who]]\n- [ ] Find out how [[example-scan]] works\n- [ ] Try it in one shop on a Saturday\n'],
  ['example-who', 'example-vinyl', '# Who collects records\n\nPeople with 50 to 500 records. Fewer than that and you remember them all.\n\n> They don’t want a database. They want to stop buying doubles.\n'],
  ['example-scan', 'example-vinyl', '# Scanning a sleeve\n\nBarcode first. Old records have none, so a photo of the cover has to work too.\n\n- [ ] Try it on ten old records\n'],
  ['example-price', 'example-vinyl', '# Price alerts\n\nOnly for things on the wish list. One message a week, never more.\n'],
  ['example-offline', 'example-vinyl', '# Shops have no signal\n\nMany record shops sit in a basement, so your shelf has to be on the phone itself.\n\n- Save the whole list on the phone\n- Look up covers later, once there is signal\n\nThat changes how [[example-scan]] works.\n', 'example-vinyl'],
  ['example-badges', 'example-vinyl', '# Badges for collectors\n\nGive people a badge for every hundred records they scan.\n\n- Could make scanning a whole shelf more fun\n- Does nothing for the person standing in the shop\n', 'example-vinyl'],
  ['example-japan', '', '# Trip to Japan\n\nTwo weeks in spring. Slow mornings, one plan a day.\n\n- [ ] Book the flights\n- [ ] Read [[example-budget]] again before booking\n- One evening just for [[example-bars]]\n'],
  ['example-budget', 'example-japan', '# Trip budget\n\nFlights are the big one. Food can be cheap if lunch is the main meal.\n'],
  ['example-bars', 'example-japan', '# Listening bars in Tokyo\n\nSmall rooms where people sit and listen to records together. Go early, talk quietly.\n\n> A room built around listening. Could [[example-vinyl]] feel like that?\n'],
  ['example-week', '', '# Sunday look back\n\nTen minutes. Read three old thoughts, link one, toss one.\n']
]
