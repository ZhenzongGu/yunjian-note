// FIFO flags and count sampled immediately after each rising edge.
// rows 0,1 are request inputs; 2,3,4 are derived outputs.
unsigned sample(unsigned wr, unsigned rd, unsigned depth, unsigned row, unsigned t) {
    if (!depth || t >= 32) return 0;
    unsigned count=0;
    for(unsigned i=0;i<=t;i++){
        unsigned put=((wr>>i)&1u) && count<depth;
        unsigned get=((rd>>i)&1u) && count>0;
        count=count+put-get;
    }
    switch(row){
    case 0: return (wr>>t)&1u;
    case 1: return (rd>>t)&1u;
    case 2: return count==depth;
    case 3: return count==0;
    default: return count;
    }
}
unsigned toggle(unsigned value,unsigned t){
    return t<32 ? value^(1u<<t) : value;
}
#ifdef TEST
#include <assert.h>
int main(void){
    assert(sample(31,0,4,2,4));
    assert(sample(0,1,4,3,0));
    assert(sample(31,16,4,4,4)==3);
    assert(sample(1,1,4,4,0)==1);
    assert(toggle(1,0)==0);
}
#endif
