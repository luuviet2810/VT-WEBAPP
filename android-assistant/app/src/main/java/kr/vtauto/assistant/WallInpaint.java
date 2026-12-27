package kr.vtauto.assistant;

/** Flat-wall interpolation for light, dark and colored lettering.
 * Refuses abrupt background edges and changes only confirmed text rectangles. */
final class WallInpaint {
    interface Pixels { int get(int x,int y); void set(int x,int y,int value); }
    static boolean safe(Pixels p,int w,int h,int left,int top,int right,int bottom) {
        int rw=right-left,rh=bottom-top;
        if(left<3||top<3||right>w-3||bottom>h-3||rw<8||rh<4||rw>w*.83||rh>h*.19||bottom>h*.48)return false;
        // Each edge must follow a smooth local color gradient; corners may differ in brightness.
        int tl=p.get(left-1,top-1),tr=p.get(right,top-1),bl=p.get(left-1,bottom),br=p.get(right,bottom);
        long sum=0;int count=0,max=0;
        for(int x=left-1;x<=right;x+=Math.max(1,rw/48)){
            double fx=(x-left+1.0)/(rw+1.0);
            int a=distance(p.get(x,top-1),mix(tl,tr,fx)),b=distance(p.get(x,bottom),mix(bl,br,fx));
            sum+=a+b;count+=2;max=Math.max(max,Math.max(a,b));
        }
        for(int y=top-1;y<=bottom;y+=Math.max(1,rh/24)){
            double fy=(y-top+1.0)/(rh+1.0);
            int a=distance(p.get(left-1,y),mix(tl,bl,fy)),b=distance(p.get(right,y),mix(tr,br,fy));
            sum+=a+b;count+=2;max=Math.max(max,Math.max(a,b));
        }
        if(max>50||sum>22L*count)return false;
        int ink=0,inspected=0;
        for(int y=top;y<bottom;y+=Math.max(1,rh/25))for(int x=left;x<right;x+=Math.max(1,rw/100)){
            double fy=(y-top+1.0)/(rh+1.0),fx=(x-left+1.0)/(rw+1.0);
            int bg=mix(mix(tl,tr,fx),mix(bl,br,fx),fy);
            if(distance(p.get(x,y),bg)>23)ink++;
            inspected++;
        }
        return ink>=Math.max(3,inspected*.012)&&ink<inspected*.80;
    }
    static void fill(Pixels p,int left,int top,int right,int bottom){fillFrom(p,p,left,top,right,bottom);}
    static void fillFrom(Pixels source,Pixels dst,int left,int top,int right,int bottom){
        for(int y=top;y<bottom;y++){
            double fy=(y-top+1.0)/(bottom-top+1.0);
            int l=source.get(left-1,y),r=source.get(right,y);
            for(int x=left;x<right;x++){
                double fx=(x-left+1.0)/(right-left+1.0);
                int a=mix(source.get(x,top-1),source.get(x,bottom),fy);
                int b=mix(l,r,fx);
                dst.set(x,y,mix(a,b,0.35));
            }
        }
    }
    private static int luma(int c){return (((c>>16)&255)*3+((c>>8)&255)*6+(c&255))/10;}
    private static int distance(int a,int b){return Math.max(Math.abs(((a>>16)&255)-((b>>16)&255)),Math.max(Math.abs(((a>>8)&255)-((b>>8)&255)),Math.abs((a&255)-(b&255))));}
    private static int average(int[] a){int r=0,g=0,b=0;for(int c:a){r+=(c>>16)&255;g+=(c>>8)&255;b+=c&255;}return 0xff000000|(r/a.length<<16)|(g/a.length<<8)|b/a.length;}
    private static int mix(int a,int b,double t){int r=(int)Math.round(((a>>16)&255)*(1-t)+((b>>16)&255)*t),g=(int)Math.round(((a>>8)&255)*(1-t)+((b>>8)&255)*t),v=(int)Math.round((a&255)*(1-t)+(b&255)*t);return 0xff000000|(r<<16)|(g<<8)|v;}
}
