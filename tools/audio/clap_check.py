import time, torch
from transformers import ClapModel, ClapProcessor
t = time.time()
m = ClapModel.from_pretrained("laion/clap-htsat-unfused").to("cuda").eval()
p = ClapProcessor.from_pretrained("laion/clap-htsat-unfused")
print("loaded", round(time.time() - t, 1), "s", torch.cuda.get_device_name(0), flush=True)
