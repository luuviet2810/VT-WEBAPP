package kr.vtauto.assistant;

/** Extra detector for Dautomall's blue-grey showroom backdrop. Detects bright letter
 * fragments even when OCR misses a cut-off glyph. Protects the foreground silhouette
 * and does not paint a full rectangle over the roof or any other car detail. */
final class WallLetterCleanup {
    private static int r(int c){return (c>>>16)&255;}
    private static int g(int c){return (c>>>8)&255;}
    private static int b(int c){return c&255;}
    private static int min(int c){return Math.min(r(c),Math.min(g(c),b(c)));}
    private static int max(int c){return Math.max(r(c),Math.max(g(c),b(c)));}
    static boolean wall(int c){return g(c)-r(c)>=6&&b(c)-r(c)>=8&&Math.abs(b(c)-g(c))<=32&&max(c)-min(c)<=100&&max(c)>=40&&max(c)<=220;}
    private static int rgb(int r,int g,int b){return 0xff000000|(r<<16)|(g<<8)|b;}
    private static int median(int[] values,int count){java.util.Arrays.sort(values,0,count);return values[count/2];}
    // A vehicle occupies a sustained vertical segment; a letter is much shorter.
    private static int[] silhouette(int[] p,int w,int rows,int h){
        int[] raw=new int[w],limit=new int[w];int window=Math.min(rows-1,Math.max(12,(int)(h*.075)));
        for(int x=0;x<w;x++){
            raw[x]=rows;int nonwall=0;for(int y=0;y<window;y++)if(!wall(p[y*w+x]))nonwall++;
            for(int y=0;y<rows-window;y++){
                if(!wall(p[y*w+x])&&nonwall>=window*.86){raw[x]=y;break;}
                if(!wall(p[y*w+x]))nonwall--;if(!wall(p[(y+window)*w+x]))nonwall++;
            }
        }
        // Smooth isolated false starts caused by letter strokes immediately above the roof.
        int radius=Math.max(2,Math.min(12,w/85));int[] neighbors=new int[radius*2+1];
        for(int x=0;x<w;x++){
            int n=0;for(int xx=Math.max(0,x-radius);xx<=Math.min(w-1,x+radius);xx++)neighbors[n++]=raw[xx];
            int m=median(neighbors,n);limit[x]=Math.max(0,Math.min(m-1,raw[x]+radius));
        }
        return limit;
    }
    // Broad horizontal foreground runs (roof, mirrors, glass) are protected even if
    // they are too shallow to appear in the vertical silhouette.
    private static int[] horizontalLimit(int[] p,int w,int rows){
        int[] limit=new int[w];java.util.Arrays.fill(limit,rows);
        int run=Math.max(27,w/12);
        for(int y=0;y<rows;y++)for(int x=0;x<w;){
            if(wall(p[y*w+x])){x++;continue;}
            int begin=x;while(x<w&&!wall(p[y*w+x]))x++;
            if(x-begin>=run)for(int xx=Math.max(0,begin-1);xx<Math.min(w,x+1);xx++)limit[xx]=Math.min(limit[xx],Math.max(0,y-1));
        }
        return limit;
    }
    private static int reference(int[] p,int w,int rows,int[] limit,int x,int y,int delta){
        // Sample wall outside the lettering vertically and across the local gradient.
        int sr=0,sg=0,sb=0,n=0;
        for(int dy=-2;dy<=2;dy++){
            if(dy==0)continue;int yy=y+dy*delta;if(yy<0||yy>=rows)continue;
            for(int dx=-1;dx<=1;dx++){
                int xx=Math.max(0,Math.min(w-1,x+dx*delta/2));if(yy>=limit[xx])continue;
                int c=p[yy*w+xx];if(!wall(c))continue;sr+=r(c);sg+=g(c);sb+=b(c);n++;
            }
        }
        return n>=3?rgb(sr/n,sg/n,sb/n):0;
    }
    private static int bandReference(int[] p,int w,int rows,int[] limit,int x,int y,int start,int end){
        int[] sums=new int[8]; // top and bottom RGB/count
        for(int k=0;k<2;k++)for(int yy=(k==0?start-8:end+3);yy<=(k==0?start-3:end+8);yy++){
            if(yy<0||yy>=rows)continue;
            for(int xx=Math.max(0,x-3);xx<=Math.min(w-1,x+3);xx++){
                if(yy>=limit[xx])continue;int c=p[yy*w+xx];if(!wall(c))continue;
                int a=k*4;sums[a]+=r(c);sums[a+1]+=g(c);sums[a+2]+=b(c);sums[a+3]++;
            }
        }
        if(sums[3]<3)return 0;double t=sums[7]>=3?(y-start+5.0)/(end-start+10.0):0;t=Math.max(0,Math.min(1,t));
        int rr=sums[0]/sums[3],gg=sums[1]/sums[3],bb=sums[2]/sums[3];
        if(t>0){rr=(int)Math.round(rr*(1-t)+sums[4]/(double)sums[7]*t);gg=(int)Math.round(gg*(1-t)+sums[5]/(double)sums[7]*t);bb=(int)Math.round(bb*(1-t)+sums[6]/(double)sums[7]*t);}
        return rgb(rr,gg,bb);
    }
    static boolean looksLikeWall(WallInpaint.Pixels image,int w,int h){
        if(w<80||h<80)return false;int total=0,matched=0;
        // Require the uninterrupted blue-grey showroom color above the vehicle, not a dashboard.
        for(int y=h/50;y<Math.max(h/50+1,h/10);y+=Math.max(1,h/80))for(int x=0;x<w;x+=Math.max(1,w/32)){
            total++;if(wall(image.get(x,y)))matched++;
        }
        return matched>=total*.68;
    }
    static int clean(WallInpaint.Pixels image,int w,int h){
        int rows=(int)(h*.48),size=w*rows;if(w<80||rows<30||size<=0||size>3_500_000||!looksLikeWall(image,w,h))return 0;
        // Bulk data avoids repeated bitmap reads during component analysis.
        int[] p=new int[size];int wallCount=0,samples=0;
        for(int y=0;y<rows;y++)for(int x=0;x<w;x++){
            int c=image.get(x,y);p[y*w+x]=c;if(x%8==0&&y%8==0){samples++;if(wall(c))wallCount++;}
        }
        if(wallCount<samples*.22)return 0;
        int[] vertical=silhouette(p,w,rows,h),limit=horizontalLimit(p,w,rows),ref=new int[size];byte[] state=new byte[size];
        int delta=Math.max(6,Math.min(22,(int)(h*.032)));
        for(int x=0;x<w;x++)for(int y=2;y<limit[x];y++){
            int i=y*w+x,c=p[i],bg=reference(p,w,rows,limit,x,y,delta);ref[i]=bg;
            if(bg==0)continue;
            // Anti-aliased white/grey text is brighter and less saturated than the blue wall.
            if(r(c)>=r(bg)+8&&g(c)>=g(bg)+3&&b(c)>=b(bg)-3&&max(c)-min(c)<=max(bg)-min(bg)+8)state[i]=1;
        }
        int[] queue=new int[size];java.util.ArrayList<int[]> components=new java.util.ArrayList<>();int[] votes=new int[rows];int changed=0,maxH=Math.max(5,(int)(h*.055)),maxW=Math.max(7,(int)(w*.36));
        for(int i=0;i<size;i++){
            if(state[i]!=1)continue;
            int head=0,tail=1;queue[0]=i;state[i]=2;int x0=i%w,x1=x0,y0=i/w,y1=y0;
            while(head<tail){int at=queue[head++],x=at%w,y=at/w;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
                for(int yy=Math.max(0,y-1);yy<=Math.min(rows-1,y+1);yy++)for(int xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
                    int next=yy*w+xx;if(state[next]==1){state[next]=2;queue[tail++]=next;}
                }
            }
            int cw=x1-x0+1,ch=y1-y0+1;
            if(ch<2||ch>maxH||cw>maxW||tail<3||y0<3||y1>=rows-2||tail>w*h*.008)continue;
            if(cw>ch*14&&x0>0&&x1<w-1)continue;
            // Strong foreground contrast and a mostly wall-toned strip just above the logo.
            int good=0,total=0,bright=0;for(int j=0;j<tail;j++)if(r(p[queue[j]])>=r(ref[queue[j]])+23)bright++;
            if(bright<Math.max(1,tail*.12))continue;
            for(int y=Math.max(0,y0-delta);y<y0;y++)for(int x=x0;x<=x1;x++){total++;if(wall(p[y*w+x]))good++;}
            if(good<total*.55)continue;
            // Only isolated, truly wall-backed strokes establish a lettering row.
            boolean isolated=true;for(int x=x0;x<=x1;x++)if(y1+3>=Math.min(vertical[x],limit[x])){isolated=false;break;}
            if(isolated&&ch>=3)for(int y=Math.max(0,y0-2);y<=Math.min(rows-1,y1+2);y++)votes[y]+=(cw>=ch*2||x0<=3||x1>=w-4)?2:1;
            components.add(new int[]{x0,y0,x1,y1});
        }
        int[] starts=new int[rows],ends=new int[rows];
        for(int y=0;y<rows;){if(votes[y]<2){y++;continue;}int start=y;while(y<rows&&votes[y]>=2)y++;for(int z=start;z<y;z++){starts[z]=start;ends[z]=y-1;}}
        for(int[] box:components){
            int x0=box[0],y0=box[1],x1=box[2],y1=box[3];
            int votesIn=0;for(int y=y0;y<=y1;y++)if(votes[y]>=2)votesIn++; boolean inLetterRow=votesIn>=(y1-y0+1)*.60;
            if(!inLetterRow)continue;
            // Patch only the local letter and fringe, restricted to the wall side of
            // the broad foreground edge. The row established above also catches edge fragments.
            for(int y=Math.max(1,y0-2);y<=Math.min(rows-2,y1+2);y++)for(int x=Math.max(0,x0-2);x<=Math.min(w-1,x1+2);x++){
                int pos=y*w+x;if(y>=limit[x]-2||ref[pos]==0||state[pos]==3)continue;
                if(r(p[pos])<r(ref[pos])-9||g(p[pos])<g(ref[pos])-9)continue;
                int bandY=Math.max(y0,Math.min(y1,y));if(votes[bandY]<2)continue;
                int bg=bandReference(p,w,rows,limit,x,y,starts[bandY],ends[bandY]);if(bg==0)continue;
                image.set(x,y,bg);state[pos]=3;changed++;
            }
        }
        // On the repeated upper logo row, a character can touch the roof and be
        // connected to a very large component. Remove the remaining bright strokes
        // strictly above the horizontal roof edge, away from side mirrors.
        for(int y=Math.max(3,(int)(h*.08));y<Math.min(rows-2,(int)(h*.30));y++){
            if(votes[y]<2)continue;
            for(int x=(int)(w*.28);x<(int)(w*.76);x++){
                int pos=y*w+x,bg=ref[pos],c=p[pos];if(y>=limit[x]-2||bg==0)continue;
                int flat=bandReference(p,w,rows,limit,x,y,starts[y],ends[y]);if(flat==0)continue;
                // Use a consistent clean wall estimate across the entire narrow lettering row.
                if(r(c)>=r(flat)-8&&g(c)>=g(flat)-8){image.set(x,y,flat);state[pos]=3;changed++;}
            }
        }
        return changed;
    }
}
