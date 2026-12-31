import AppKit
let base = URL(fileURLWithPath:FileManager.default.currentDirectoryPath)
func output(_ name:String,_ w:Int,_ h:Int,_ draw:()->Void) {
 let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w,pixelsHigh:h,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
 let previous=NSGraphicsContext.current
 NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
 draw()
 NSGraphicsContext.current=previous
 try! rep.representation(using:.png,properties:[:])!.write(to:base.appendingPathComponent("assets/"+name+".png"))
}
let ink=NSColor(srgbRed:0.046,green:0.056,blue:0.082,alpha:1)
let mint=NSColor(srgbRed:0.447,green:0.886,blue:0.77,alpha:1)
func mark(_ x:CGFloat,_ y:CGFloat,_ size:CGFloat){
 mint.setFill()
 for ps in [[[4,12],[20,3],[36,12],[29,16],[20,11],[11,16]],[[3,16],[10,20],[10,26],[16,29],[16,37],[3,30]],[[37,16],[30,20],[30,26],[24,29],[24,37],[37,30]],[[14,19],[20,15],[26,19],[26,26],[20,30],[14,26]]]{
 let path=NSBezierPath()
 for (i,p) in ps.enumerated(){let pt=NSPoint(x:x+CGFloat(p[0])*size/40,y:y+CGFloat(40-p[1])*size/40);if i==0{path.move(to:pt)}else{path.line(to:pt)}}
 path.close();path.fill()
 }
}
output("icon",1024,1024){
 ink.setFill();NSBezierPath(roundedRect:NSRect(x:0,y:0,width:1024,height:1024),xRadius:200,yRadius:200).fill();mark(90,90,844)
}
output("social",1280,640){
 ink.setFill();NSRect(x:0,y:0,width:1280,height:640).fill()
 let image=NSImage(contentsOf:base.appendingPathComponent("assets/headquarters.png"))!
 image.draw(in:NSRect(x:430,y:44,width:850,height:531))
 NSGradient(starting:ink,ending:ink.withAlphaComponent(0))!.draw(in:NSRect(x:430,y:44,width:110,height:531),angle:0)
 mark(51,377,86)
 func label(_ text:String,_ y:CGFloat,_ size:CGFloat,_ color:NSColor,_ weight:NSFont.Weight){
 (text as NSString).draw(at:NSPoint(x:58,y:y),withAttributes:[.font:NSFont.systemFont(ofSize:size,weight:weight),.foregroundColor:color])
 }
 label("Swarmeling",283,66,.white,.bold)
 label("One prompt.",217,32,mint,.medium)
 label("An entire workforce.",177,32,mint,.medium)
}
